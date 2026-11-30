import "dotenv/config";
import mysql from "mysql2/promise";

let connection = null;

async function getConnection() {
    if (connection !== null) {
        return connection;
    }

    const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
    if (!DB_HOST || !DB_USER || DB_PASSWORD === undefined || !DB_NAME) {
        throw new Error("Missing database environment variables.");
    }

    connection = await mysql.createConnection({
        host: DB_HOST,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        port: Number(process.env.DB_PORT || 3306)
    });

    return connection;
}

function shouldReconnect(error) {
    const reconnectCodes = new Set([
        'PROTOCOL_CONNECTION_LOST',
        'ECONNRESET',
        'ECONNREFUSED',
        'ENOTFOUND'
    ]);

    return reconnectCodes.has(error?.code);
}

async function query(sql, params) {
    try {
        const activeConnection = await getConnection();
        const [results, ] = await activeConnection.query(sql, params);
        return results;
    } catch (error) {
        if (!shouldReconnect(error)) {
            throw error;
        }

        // Drop stale connection and retry once.
        connection = null;
        const activeConnection = await getConnection();
        const [results, ] = await activeConnection.query(sql, params);
        return results;
    }
}

export { query };
