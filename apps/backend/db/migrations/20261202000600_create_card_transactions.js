// Movimientos de una tarjeta: sello, redención o ajuste. Es el historial
// auditable, así que solo se insertan: un trigger impide UPDATE y DELETE.
//
// quantity:
//   stamp       → sellos agregados (> 0)
//   redemption  → sellos consumidos al canjear el premio (> 0)
//   adjustment  → corrección manual (positiva o negativa, distinta de 0)

export async function up(knex) {
    await knex.schema.createTable('card_transactions', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.uuid('card_id').notNullable();
        table.string('type', 20).notNullable();
        table.integer('quantity').notNullable();
        // Quién lo hizo. NULL = acción del sistema.
        table.uuid('user_id').nullable();
        table.string('note', 255).nullable();
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

        // La tarjeta y el usuario deben ser del mismo comercio que el movimiento.
        table.foreign(['merchant_id', 'card_id'])
            .references(['merchant_id', 'id']).inTable('cards').onDelete('RESTRICT');
        table.foreign(['merchant_id', 'user_id'])
            .references(['merchant_id', 'id']).inTable('users').onDelete('RESTRICT');

        table.index(['merchant_id']);
        table.index(['card_id', 'created_at']);
    });

    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_type_check CHECK (type IN ('stamp', 'redemption', 'adjustment')),
            ADD CONSTRAINT card_transactions_quantity_check CHECK (
                (type IN ('stamp', 'redemption') AND quantity > 0)
                OR (type = 'adjustment' AND quantity <> 0)
            )
    `);

    await knex.raw(`
        CREATE FUNCTION card_transactions_append_only() RETURNS trigger AS $$
        BEGIN
            RAISE EXCEPTION 'card_transactions es solo de inserción: no se permite %', TG_OP;
        END;
        $$ LANGUAGE plpgsql
    `);

    await knex.raw(`
        CREATE TRIGGER card_transactions_no_update_delete
            BEFORE UPDATE OR DELETE ON card_transactions
            FOR EACH ROW EXECUTE FUNCTION card_transactions_append_only()
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('card_transactions');
    await knex.raw('DROP FUNCTION IF EXISTS card_transactions_append_only()');
}
