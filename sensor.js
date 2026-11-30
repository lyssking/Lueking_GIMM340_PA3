import { query } from "./connection.js";

async function insertSensorData(deviceId, distance_cm) {
    return query(
        `INSERT INTO sensor_readings (device_id, distance_cm)
         VALUES (?, ?)`,
        [deviceId.trim(), distance_cm]
    );
}

export { insertSensorData };
