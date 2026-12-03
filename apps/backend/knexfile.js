// knexfile.js
import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Precedencia de la conexión (igual que en Passo):
//   1. DB_*          → desarrollo local
//   2. PG*           → variables estándar de PostgreSQL (Railway)
//   3. DATABASE_URL  → solo si no hay host + database por las vías anteriores
const discreteConnection = {
    host: process.env.DB_HOST || process.env.PGHOST,
    user: process.env.DB_USER || process.env.PGUSER,
    password: process.env.DB_PASSWORD || process.env.PGPASSWORD,
    port: process.env.DB_PORT || process.env.PGPORT || 5432,
};

// Fuera de localhost casi siempre hace falta SSL sin validar el certificado.
const urlConnection = (url) => ({
    connectionString: url,
    ...(/localhost|127\.0\.0\.1/.test(url) ? {} : { ssl: { rejectUnauthorized: false } }),
});

export const resolveConnection = () => {
    const database = process.env.DB_NAME || process.env.PGDATABASE;

    if (discreteConnection.host && database) {
        return { ...discreteConnection, database };
    }

    if (process.env.DATABASE_URL) {
        return urlConnection(process.env.DATABASE_URL);
    }

    // Config incompleta: assertConnection falla con un mensaje claro.
    return { ...discreteConnection, database };
};

const migrations = {
    tableName: 'knex_migrations',
    directory: path.join(__dirname, 'db', 'migrations'),
    extension: 'js',
};

// compileSqlOnError: false → los errores no copian los valores de la consulta
// (teléfonos, nombres, hashes) en los logs; solo el SQL con $1, $2…
const base = { client: 'pg', compileSqlOnError: false, migrations };

export default {
    development: { ...base, connection: resolveConnection() },
    production: { ...base, connection: resolveConnection() },
};
