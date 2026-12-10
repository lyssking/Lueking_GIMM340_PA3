import "dotenv/config";
import express from "express";
import { pathToFileURL } from "node:url";
import { sendSMS } from "./twilio.js";
import { insertSensorData } from "./sensor.js";

const app = express();

app.use(express.json());

app.post("/api/sensor", async (req, res) => {
    const {
        deviceId,
        distance_cm,
        light_level,
        scenario
    } = req.body ?? {};

    // Validate device ID and distance
    if (
        typeof deviceId !== "string" ||
        deviceId.trim().length === 0 ||
        deviceId.length > 64 ||
        !Number.isFinite(distance_cm) ||
        distance_cm < 0 ||
        distance_cm > 99999999.99
    ) {
        return res.status(400).json({
            error: "Provide a deviceId and a valid distance_cm."
        });
    }

    // Validate photoresistor reading
    if (
        !Number.isInteger(light_level) ||
        light_level < 0 ||
        light_level > 1023
    ) {
        return res.status(400).json({
            error: "Provide a valid light_level between 0 and 1023."
        });
    }

    // Validate collection scenario
    if (
        typeof scenario !== "string" ||
        scenario.trim().length === 0 ||
        scenario.length > 50
    ) {
        return res.status(400).json({
            error: "Provide a valid scenario."
        });
    }

    // Save both sensor readings to MySQL
    try {
        await insertSensorData(
            deviceId,
            distance_cm,
            light_level,
            scenario
        );

        return res.status(201).json({
            message: "Sensor readings saved"
        });

    } catch (error) {
        console.error(
            "Sensor save failed:",
            error.code ?? "configuration or database error"
        );

        return res.status(500).json({
            error: "Could not save sensor readings"
        });
    }
});

// Twilio test endpoint
app.post("/test-sms", async (req, res) => {
    const { to, body } = req.body ?? {};

    try {
        const message = await sendSMS(to, body);

        res.json({
            success: true,
            message: "SMS submitted successfully.",
            sid: message.sid
        });

    } catch (error) {
        console.error(
            "SMS submission failed:",
            error.code ?? "unknown error"
        );

        res.status(500).json({
            success: false,
            message: "SMS submission failed."
        });
    }
});

// Start server
if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    app.listen(3000, () => {
        console.log("Server running on port 3000");
    });
}

export { app };