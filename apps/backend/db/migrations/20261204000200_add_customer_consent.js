// FID-18: registro de clientes desde el QR del local.
//
// customers
//   consent_accepted_at  cuándo aceptó el tratamiento de datos (Ley 1581 de 2012)
//   consent_version      qué versión del texto aceptó (habeas-data-v1…)
//   source               por dónde llegó: panel (lo creó el comercio) | qr (se registró solo)
//
// Los clientes que ya existen quedan como 'panel' y sin constancia: los creó el comercio.

export async function up(knex) {
    await knex.schema.alterTable('customers', (table) => {
        table.timestamp('consent_accepted_at', { useTz: true }).nullable();
        table.string('consent_version', 30).nullable();
        table.string('source', 20).notNullable().defaultTo('panel');
    });

    await knex.raw(`
        ALTER TABLE customers
            ADD CONSTRAINT customers_source_check CHECK (source IN ('panel', 'qr')),
            ADD CONSTRAINT customers_consent_check CHECK (
                source <> 'qr' OR (consent_accepted_at IS NOT NULL AND consent_version IS NOT NULL)
            )
    `);

    // Para el tope de registros por hora de cada comercio.
    await knex.raw(`
        CREATE INDEX customers_qr_signups_idx ON customers (merchant_id, created_at)
            WHERE source = 'qr'
    `);
}

export async function down(knex) {
    await knex.raw('DROP INDEX IF EXISTS customers_qr_signups_idx');
    await knex.raw(`
        ALTER TABLE customers
            DROP CONSTRAINT IF EXISTS customers_source_check,
            DROP CONSTRAINT IF EXISTS customers_consent_check
    `);
    await knex.schema.alterTable('customers', (table) => {
        table.dropColumns('consent_accepted_at', 'consent_version', 'source');
    });
}
