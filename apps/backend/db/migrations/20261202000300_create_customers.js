// Clientes finales. Separados por comercio: la misma persona en dos comercios
// son dos registros distintos. No inician sesión ni tienen contraseña.

export async function up(knex) {
    await knex.schema.createTable('customers', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.string('name', 120).notNullable();
        table.string('phone', 20).notNullable();
        table.date('birth_date').nullable();
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

        // Un teléfono no se repite dentro del mismo comercio (y sirve de índice por merchant_id).
        table.unique(['merchant_id', 'phone']);
        // Destino de FKs compuestas: garantiza que una tarjeta y su cliente sean del mismo comercio.
        table.unique(['merchant_id', 'id']);
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('customers');
}
