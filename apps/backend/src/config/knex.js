import 'dotenv/config';
import knexFactory from 'knex';
import knexfile from '#knexfile';
import { assertConnection } from '#db/connectionInfo.js';

const environment = process.env.NODE_ENV || 'development';
const config = knexfile[environment];

if (!config) {
    throw new Error(`No existe configuración de Knex para NODE_ENV=${environment}.`);
}

// Falla al arrancar con un mensaje claro en vez de en la primera consulta.
assertConnection(config.connection, environment);

const knex = knexFactory(config);

export default knex;
