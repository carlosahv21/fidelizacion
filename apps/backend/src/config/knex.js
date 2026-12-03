import 'dotenv/config';
import knexFactory from 'knex';
import pg from 'pg';
import knexfile from '#knexfile';
import { assertConnection } from '#db/connectionInfo.js';

const environment = process.env.NODE_ENV || 'development';
const config = knexfile[environment];

if (!config) {
    throw new Error(`No existe configuración de Knex para NODE_ENV=${environment}.`);
}

// Falla al arrancar con un mensaje claro en vez de en la primera consulta.
assertConnection(config.connection, environment);

// Las columnas DATE (p. ej. birth_date) se devuelven como texto 'YYYY-MM-DD'.
// Sin esto, pg las convierte a Date a medianoche local y al serializarlas a
// JSON se corren de zona horaria ('1990-05-14T05:00:00.000Z').
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

const knex = knexFactory(config);

export default knex;
