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
async function getSensorSummary() {
    return query(`
        SELECT
            scenario,
            COUNT(*) AS total_readings,
            ROUND(AVG(distance_cm), 2) AS avg_distance,
            ROUND(AVG(light_level), 2) AS avg_light
        FROM sensor_readings
        WHERE device_id = 'arduino-01'
        AND scenario IN (
            'normal',
            'low_light',
            'intrusion',
            'combined_hazard'
        )
        AND light_level IS NOT NULL
        GROUP BY scenario
    `);
}
async function getSensorReadings(scenario) {
    return query(`
        SELECT
            id,
            distance_cm,
            light_level,
            scenario,
            received_at
        FROM sensor_readings
        WHERE device_id = 'arduino-01'
        AND scenario IN (
            'normal',
            'low_light',
            'intrusion',
            'combined_hazard'
        )
        AND light_level IS NOT NULL
        AND (? = 'all' OR scenario = ?)
        ORDER BY received_at DESC, id DESC
        LIMIT 1500
    `, [scenario, scenario]);
}

export { insertSensorData, getSensorSummary, getSensorReadings };    