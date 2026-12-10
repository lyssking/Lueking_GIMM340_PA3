import { query } from "./connection.js";

async function insertSensorData(
    deviceId,
    distance_cm,
    light_level,
    scenario
) {
    return query(
        `INSERT INTO sensor_readings
        (device_id, distance_cm, light_level, scenario)
        VALUES (?, ?, ?, ?)`,
        [deviceId.trim(), distance_cm, light_level, scenario]
    );
}

export { insertSensorData };    