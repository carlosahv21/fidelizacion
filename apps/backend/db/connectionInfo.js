// db/connectionInfo.js
// Describe y valida la conexión SIN exponer credenciales.
// Regla: de aquí nunca sale una contraseña ni una DATABASE_URL completa.

export function describeConnection(connection) {
    if (connection?.connectionString) {
        try {
            const url = new URL(connection.connectionString);
            return {
                source: 'DATABASE_URL',
                host: url.hostname,
                port: url.port || 5432,
                database: url.pathname.replace(/^\//, '') || undefined,
            };
        } catch {
            return { source: 'DATABASE_URL', host: undefined, port: undefined, database: undefined };
        }
    }

    return {
        source: 'DB_*/PG*',
        host: connection?.host,
        port: connection?.port,
        database: connection?.database,
    };
}

export function assertConnection(connection, env) {
    if (connection?.connectionString) return;

    const missing = [];
    if (!connection?.host) missing.push('DB_HOST');
    if (!connection?.database) missing.push('DB_NAME');
    if (!connection?.user) missing.push('DB_USER');

    if (missing.length) {
        throw new Error(
            `Falta configuración de base de datos para NODE_ENV=${env}: ${missing.join(', ')}.\n` +
            '   Copia apps/backend/.env.example a apps/backend/.env y complétalo,\n' +
            '   o define DATABASE_URL.'
        );
    }
}

export function printConnection(env, connection) {
    const { source, host, port, database } = describeConnection(connection);
    console.log(`🔌 Base de datos (${env}, vía ${source}): ${host}:${port}/${database}`);
}
