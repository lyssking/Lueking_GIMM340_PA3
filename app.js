import "dotenv/config";
import express from "express";
import { pathToFileURL } from "node:url";
import { sendSMS } from "./twilio.js";  
import { insertSensorData } from "./sensor.js";

const app = express();

app.use(express.json());

app.post("/api/sensor", async (req, res) => {
    const { deviceId, distance_cm } = req.body ?? {};

    if (typeof deviceId !== "string" || deviceId.trim().length === 0 ||
        deviceId.length > 64 || !Number.isFinite(distance_cm) ||
        distance_cm < 0 || distance_cm > 99999999.99) {
        return res.status(400).json({
            error: "Provide a deviceId and a valid distance_cm."
        });
    }

    try {
        await insertSensorData(deviceId, distance_cm);
        return res.status(201).json({ message: "Distance reading saved" });
    } catch (error) {
        console.error("Sensor save failed:", error.code ?? "configuration or database error");
        return res.status(500).json({ error: "Could not save distance reading" });
    }
});

app.post("/test-sms", async (req, res) => {
    const { to, body } = req.body ?? {};

    // Omitted values use the defaults inside the SMS module.
    if ((to !== undefined && (typeof to !== "string" || !/^\+[1-9]\d{1,14}$/.test(to))) ||
        (body !== undefined && (typeof body !== "string" || body.trim().length === 0 || body.length > 1600))) {
        return res.status(400).json({
            success: false,
            message: "If supplied, use a recipient in international format (starting with +) and a message of 1–1600 characters."
        });
    }

    try {
        const message = await sendSMS(to, body);
        res.json({
            success: true,
            message: "SMS submitted successfully.",
            sid: message.sid
        });
    } catch (error) {
        console.error("SMS submission failed:", error.code ?? "unknown error");
        res.status(500).json({
            success: false,
            message: "SMS submission failed."
        });
    }
});


if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    app.listen(3000, () => {
        console.log("Server running on port 3000");
    });
}

export { app };
