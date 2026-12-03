// db/migrate.js
//   npm run migrate        → aplica las migraciones pendientes (idempotente)
//   npm run migrate:fresh  → borra el esquema completo y migra desde cero.
//                            BLOQUEADO con NODE_ENV=production.
import knexFactory from 'knex';
import knexfile from '#knexfile';
import { assertConnection, printConnection } from '#db/connectionInfo.js';

const env = process.env.NODE_ENV || 'development';
const isFresh = process.argv.includes('--fresh');

// Guarda ANTES de abrir la conexión: --fresh ejecuta DROP SCHEMA public CASCADE.
if (isFresh && env === 'production') {
    console.error('\n🛑 BLOQUEADO: migrate:fresh está deshabilitado en producción (borraría todos los datos).\n');
    process.exit(1);
}

const config = knexfile[env];
if (!config) {
    console.error(`\n❌ No existe configuración de Knex para NODE_ENV=${env}.\n`);
    process.exit(1);
}

try {
    assertConnection(config.connection, env);
} catch (err) {
    console.error(`\n❌ ${err.message}\n`);
    process.exit(1);
}

printConnection(env, config.connection);

const db = knexFactory(config);

async function run() {
    try {
        if (isFresh) {
            console.log('🧨 Fresh: eliminando el esquema completo...');
            await db.raw('DROP SCHEMA public CASCADE');
            await db.raw('CREATE SCHEMA public');
        }

        const [batch, applied] = await db.migrate.latest();

        if (applied.length === 0) {
            console.log('✓ La base ya estaba al día. No se aplicó ninguna migración.');
        } else {
            console.log(`✅ Batch ${batch}: ${applied.length} migración(es) aplicadas:`);
            applied.forEach((file) => console.log(`   • ${file}`));
        }
    } catch (err) {
        console.error('❌ Error en la migración:', err.message);
        process.exitCode = 1;
    } finally {
        await db.destroy();
    }
}

run();
