import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { Readable } from "node:stream";
import { ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";

// Replace external services and dotenv before loading any project modules.
// These checks cannot load .env or send an SMS or database request.
const calls = [];
const databaseCalls = [];
const databaseConnections = [];
let databaseFailure;
let rejectSMS = false;
globalThis.pa5FakeTwilio = () => ({
    messages: {
        async create(message) {
            calls.push(message);
            if (rejectSMS) throw Object.assign(new Error("Simulated failure"), { code: "TEST_FAILURE" });
            return { sid: "SIMULATED_MESSAGE", status: "queued" };
        }
    }
});
globalThis.pa5FakeMysql = {
    async createConnection(config) {
        databaseConnections.push(config);
        return {
            async query(sql, params) {
                databaseCalls.push({ sql, params });
                if (databaseFailure) throw Object.assign(new Error("Simulated database failure"), { code: databaseFailure });
                return [{ affectedRows: 1, insertId: 1 }, []];
            }
        };
    }
};
const replacements = {
    "dotenv/config": "export {};",
    "twilio": "export default globalThis.pa5FakeTwilio;",
    "mysql2/promise": "export default globalThis.pa5FakeMysql;"
};
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (Object.hasOwn(replacements, specifier)) {
            return { url: `data:text/javascript,${encodeURIComponent(replacements[specifier])}`, shortCircuit: true };
        }
        return nextResolve(specifier, context);
    }
});
process.env.TWILIO_ACCOUNT_SID = "TEST_SID";
process.env.TWILIO_AUTH_TOKEN = "TEST_TOKEN";
process.env.TWILIO_PHONE_NUMBER = "+12025550100";
process.env.MY_PHONE_NUMBER = "+12025550102";

const smsModule = await import("../twilio.js");
assert.deepEqual(Object.keys(smsModule), ["sendSMS"]);
const database = await import("../connection.js");
assert.equal(typeof database.query, "function");
const { app } = await import("../app.js");
function request(path, method = "GET", body) {
    return new Promise((resolve, reject) => {
        const content = body === undefined ? null : Buffer.from(JSON.stringify(body));
        const req = Readable.from(content ? [content] : []);
        Object.assign(req, {
            url: path, method, httpVersion: "1.1", socket: {},
            headers: content ? { "content-type": "application/json", "content-length": String(content.length) } : {}
        });
        const res = new ServerResponse(req);
        res.end = (chunk) => {
            const text = chunk ? chunk.toString() : "";
            resolve({ status: res.statusCode, json: async () => JSON.parse(text) });
            return res;
        };
        app.handle(req, res, error => {
            if (error) reject(error);
            else { res.statusCode = 404; res.end(); }
        });
    });
}
function post(path, body) { return request(path, "POST", body); }
{
    for (const input of [{ to: "bad", body: "hello" }, { to: "+12025550101", body: " " },
        { to: null }, { to: "" }, { body: null }, { body: "" },
        { to: "+12025550101", body: 42 }, { to: "+12025550101", body: "x".repeat(1601) }]) {
        assert.equal((await post("/test-sms", input)).status, 400);
    }
    assert.equal(calls.length, 0);

    const response = await post("/test-sms", { to: "+12025550101", body: "Test message" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        success: true, message: "SMS submitted successfully.", sid: "SIMULATED_MESSAGE"
    });
    assert.deepEqual(calls[0], { to: "+12025550101", from: "+12025550100", body: "Test message" });

    const defaultMessage = { to: "+12025550102", from: "+12025550100", body: "sms_internal_alerts" };
    assert.equal((await request("/test-sms", "POST")).status, 200);
    assert.deepEqual(calls.at(-1), defaultMessage);
    assert.equal((await post("/test-sms", {})).status, 200);
    assert.deepEqual(calls.at(-1), defaultMessage);
    await smsModule.sendSMS();
    assert.deepEqual(calls.at(-1), defaultMessage);
    assert.equal((await post("/test-sms", { to: "+12025550103" })).status, 200);
    assert.deepEqual(calls.at(-1), { ...defaultMessage, to: "+12025550103" });
    assert.equal((await post("/test-sms", { body: "Alternate message" })).status, 200);
    assert.deepEqual(calls.at(-1), { ...defaultMessage, body: "Alternate message" });

    delete process.env.MY_PHONE_NUMBER;
    const beforeMissingRecipient = calls.length;
    assert.equal((await request("/test-sms", "POST")).status, 500);
    assert.equal(calls.length, beforeMissingRecipient);
    assert.equal((await post("/test-sms", { to: "+12025550103" })).status, 200);
    process.env.MY_PHONE_NUMBER = "invalid";
    const beforeInvalidRecipient = calls.length;
    assert.equal((await request("/test-sms", "POST")).status, 500);
    assert.equal(calls.length, beforeInvalidRecipient);
    process.env.MY_PHONE_NUMBER = "+12025550102";

    rejectSMS = true;
    const failed = await post("/test-sms", { to: "+12025550101", body: "Test failure" });
    assert.equal(failed.status, 500);
    assert.equal((await failed.json()).success, false);
    rejectSMS = false;

    delete process.env.TWILIO_AUTH_TOKEN;
    const beforeMissingConfig = calls.length;
    assert.equal((await post("/test-sms", { to: "+12025550101", body: "Missing config" })).status, 500);
    assert.equal(calls.length, beforeMissingConfig);
    assert.equal((await request("/test-sms")).status, 404);

    const beforeSensors = calls.length;
    for (const input of [{}, { temperature: 22 }, { deviceId: " ", distance_cm: 12 },
        { deviceId: "a".repeat(65), distance_cm: 12 }, { deviceId: "arduino-01", distance_cm: -1 },
        { deviceId: "arduino-01", distance_cm: "12" }, { deviceId: "arduino-01", distance_cm: 100000000 },
        { deviceId: "arduino-01", distance_cm: null }]) {
        assert.equal((await post("/api/sensor", input)).status, 400);
    }
    assert.equal(databaseCalls.length, 0);

    for (const key of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME", "DB_PORT"]) delete process.env[key];
    assert.equal((await post("/api/sensor", { deviceId: "arduino-01", distance_cm: 12 })).status, 500);
    assert.equal(databaseConnections.length, 0);
    Object.assign(process.env, {
        DB_HOST: "fake-host", DB_USER: "fake-user", DB_PASSWORD: "fake-password",
        DB_NAME: "fake-database", DB_PORT: "3307"
    });

    const sensor = await post("/api/sensor", { deviceId: " arduino-01 ", distance_cm: 12.5 });
    assert.equal(sensor.status, 201);
    assert.deepEqual(await sensor.json(), { message: "Distance reading saved" });
    assert.match(databaseCalls[0].sql, /INSERT INTO sensor_readings \(device_id, distance_cm\)\s+VALUES \(\?, \?\)/);
    assert.deepEqual(databaseCalls[0].params, ["arduino-01", 12.5]);
    assert.equal(databaseConnections[0].port, 3307);
    assert.equal((await post("/api/sensor", { deviceId: "arduino-01", distance_cm: 0 })).status, 201);
    assert.equal((await post("/api/sensor", { deviceId: "arduino-01", distance_cm: 99999999.99 })).status, 201);

    databaseFailure = "ER_NO_SUCH_TABLE";
    const failedSensor = await post("/api/sensor", { deviceId: "arduino-01", distance_cm: 5 });
    assert.equal(failedSensor.status, 500);
    assert.deepEqual(await failedSensor.json(), { error: "Could not save distance reading" });
    databaseFailure = undefined;
    assert.equal(calls.length, beforeSensors, "Sensor readings must not send SMS automatically");

    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
    const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url)));
    assert.deepEqual(pkg.dependencies, lock.packages[""].dependencies);
    console.log("PASS: default SMS recipient/template, optional overrides, missing/invalid recipient handling, simulated SMS success/failure, sensor inserts/validation, database configuration/failures, and dependency consistency.");
}
