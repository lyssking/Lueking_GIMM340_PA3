import "dotenv/config";
import express from "express";
import { pathToFileURL, fileURLToPath } from "node:url";
import { sendSMS } from "./twilio.js";
import {
    insertSensorData,
    getSensorSummary,
    getSensorReadings
} from "./sensor.js";

const app = express();

const validScenarios = [
    "normal",
    "low_light",
    "intrusion",
    "combined_hazard"
];

let lastScenario = "normal";
const alertTimes = {};
const alertCooldown = 60000;

app.use(express.json());

app.use(express.static(
    fileURLToPath(new URL("./public", import.meta.url)),
    { index: false }
));

app.get("/", (req, res) => {
    res.sendFile(
        fileURLToPath(new URL("./public/index.html", import.meta.url))
    );
});

function checkAlert(deviceId, scenario) {

    if (deviceId.trim() !== "arduino-01") {
        return;
    }

    if (scenario === lastScenario) {
        return;
    }

    lastScenario = scenario;

    if (scenario === "normal") {
        return;
    }

    const currentTime = Date.now();
    const lastAlert = alertTimes[scenario] || 0;

    if (currentTime - lastAlert < alertCooldown) {
        return;
    }

    alertTimes[scenario] = currentTime;

    sendSMS(undefined, "sms_internal_alerts")
        .then(() => {
            console.log("Alert submitted:", scenario);
        })
        .catch(error => {
            console.error("Alert failed:", error.code ?? error.message);
        });
}

app.post("/api/sensor", async (req, res) => {

    const {
        deviceId,
        distance_cm,
        light_level,
        scenario
    } = req.body ?? {};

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

    if (
        !Number.isInteger(light_level) ||
        light_level < 0 ||
        light_level > 1023
    ) {
        return res.status(400).json({
            error: "Provide a valid light_level between 0 and 1023."
        });
    }

    if (!validScenarios.includes(scenario)) {
        return res.status(400).json({
            error: "Provide a valid scenario."
        });
    }

    try {

        await insertSensorData(
            deviceId,
            distance_cm,
            light_level,
            scenario
        );

        checkAlert(deviceId, scenario);

        return res.status(201).json({
            message: "Sensor readings saved"
        });

    } catch (error) {

        console.error("Sensor save failed:", error.code);

        return res.status(500).json({
            error: "Could not save sensor readings"
        });
    }
});

app.post("/test-sms", async (req, res) => {

    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip)) {
        return res.status(403).json({
            error: "Local testing only."
        });
    }

    try {

        const message = await sendSMS(
            undefined,
            "sms_internal_alerts"
        );

        res.json({
            success: true,
            message: "SMS submitted successfully.",
            sid: message.sid
        });

    } catch (error) {

        console.error("SMS submission failed:", error.code);

        res.status(500).json({
            success: false,
            message: "SMS submission failed."
        });
    }
});

app.get("/api/summary", async (req, res) => {

    try {

        const results = await getSensorSummary();
        res.json(results);

    } catch (error) {

        console.error(error.code);

        res.status(500).json({
            error: "Unable to retrieve summary"
        });
    }
});

app.get("/api/readings", async (req, res) => {

    const scenario = req.query.scenario ?? "all";

    if (scenario !== "all" && !validScenarios.includes(scenario)) {
        return res.status(400).json({
            error: "Invalid scenario"
        });
    }

    try {

        const results = await getSensorReadings(scenario);
        res.json(results);

    } catch (error) {

        console.error(error.code);

        res.status(500).json({
            error: "Unable to retrieve readings"
        });
    }
});

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    app.listen(3000, () => {
        console.log("Server running on port 3000");
    });
}

export { app };