// FID-28: gestión de clientes desde el panel y papelera.
//
// customers
//   consent_registered_by  usuario del panel que registró la autorización del cliente
//   deleted_at / deleted_by  en la papelera desde / quién lo movió (restaurable)
//   anonymized_at          borrado definitivo: nombre "Cliente eliminado", sin celular
//                          ni cumpleaños. Sus sellos siguen en el historial.
//   phone                  ahora puede ser NULL, pero solo si el cliente fue anonimizado
//
// cards.last_stamp_at: último sello, para ordenar la lista sin recorrer el historial.

export async function up(knex) {
    await knex.schema.alterTable('customers', (table) => {
        table.uuid('consent_registered_by').nullable();
        table.timestamp('deleted_at', { useTz: true }).nullable();
        table.uuid('deleted_by').nullable();
        table.timestamp('anonymized_at', { useTz: true }).nullable();

        // Los usuarios deben ser del mismo comercio que el cliente.
        table.foreign(['merchant_id', 'consent_registered_by'])
            .references(['merchant_id', 'id']).inTable('users').onDelete('RESTRICT');
        table.foreign(['merchant_id', 'deleted_by'])
            .references(['merchant_id', 'id']).inTable('users').onDelete('RESTRICT');
    });

    await knex.raw('ALTER TABLE customers ALTER COLUMN phone DROP NOT NULL');
    await knex.raw(`
        ALTER TABLE customers
            ADD CONSTRAINT customers_phone_check CHECK (phone IS NOT NULL OR anonymized_at IS NOT NULL),
            ADD CONSTRAINT customers_anonymized_check CHECK (anonymized_at IS NULL OR deleted_at IS NOT NULL)
    `);

    await knex.raw('CREATE INDEX customers_merchant_created_idx ON customers (merchant_id, created_at)');
    await knex.raw('CREATE INDEX customers_merchant_name_idx ON customers (merchant_id, lower(name))');
    // Papelera: los que esperan el borrado definitivo.
    await knex.raw(`
        CREATE INDEX customers_trash_idx ON customers (deleted_at)
            WHERE deleted_at IS NOT NULL AND anonymized_at IS NULL
    `);

    await knex.schema.alterTable('cards', (table) => {
        table.timestamp('last_stamp_at', { useTz: true }).nullable();
    });
    await knex.raw(`
        UPDATE cards c
           SET last_stamp_at = t.last_at
          FROM (SELECT card_id, max(created_at) AS last_at
                  FROM card_transactions
                 WHERE type = 'stamp'
                 GROUP BY card_id) t
         WHERE t.card_id = c.id
    `);
    await knex.raw('CREATE INDEX cards_merchant_last_stamp_idx ON cards (merchant_id, last_stamp_at)');
}

export async function down(knex) {
    await knex.raw('DROP INDEX IF EXISTS cards_merchant_last_stamp_idx');
    await knex.schema.alterTable('cards', (table) => {
        table.dropColumn('last_stamp_at');
    });

    await knex.raw('DROP INDEX IF EXISTS customers_trash_idx');
    await knex.raw('DROP INDEX IF EXISTS customers_merchant_name_idx');
    await knex.raw('DROP INDEX IF EXISTS customers_merchant_created_idx');
    await knex.raw(`
        ALTER TABLE customers
            DROP CONSTRAINT IF EXISTS customers_phone_check,
            DROP CONSTRAINT IF EXISTS customers_anonymized_check
    `);
    // Falla a propósito si ya hay clientes anonimizados (sin celular).
    await knex.raw('ALTER TABLE customers ALTER COLUMN phone SET NOT NULL');
    await knex.schema.alterTable('customers', (table) => {
        table.dropForeign(['merchant_id', 'consent_registered_by']);
        table.dropForeign(['merchant_id', 'deleted_by']);
        table.dropColumns('consent_registered_by', 'deleted_at', 'deleted_by', 'anonymized_at');
    });
}
