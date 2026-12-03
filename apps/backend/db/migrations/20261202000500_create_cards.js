// Tarjeta de un cliente en un programa. Su id (UUID) es el identificador público
// que viaja en el QR y en el Wallet: no es adivinable.
// Al redimir, current_stamps vuelve a 0, rewards_redeemed suma 1 y la MISMA
// tarjeta sigue en el Wallet del cliente (no se emite una nueva).

export async function up(knex) {
    await knex.schema.createTable('cards', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.uuid('customer_id').notNullable();
        table.uuid('program_id').notNullable();
        table.integer('current_stamps').notNullable().defaultTo(0);
        table.integer('rewards_redeemed').notNullable().defaultTo(0);
        table.string('status', 20).notNullable().defaultTo('active');
        // Identificadores de los pases emitidos (FID-9 Google, FID-8 Apple).
        table.string('google_wallet_object_id', 255).nullable().unique();
        table.string('apple_serial_number', 255).nullable().unique();
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

        // FKs compuestas: el cliente y el programa deben ser del MISMO comercio
        // que la tarjeta. La base lo impide aunque el código se equivoque.
        table.foreign(['merchant_id', 'customer_id'])
            .references(['merchant_id', 'id']).inTable('customers').onDelete('RESTRICT');
        table.foreign(['merchant_id', 'program_id'])
            .references(['merchant_id', 'id']).inTable('loyalty_programs').onDelete('RESTRICT');

        table.index(['merchant_id']);
        // Una tarjeta por cliente y programa.
        table.unique(['customer_id', 'program_id']);
        table.unique(['merchant_id', 'id']);
    });

    await knex.raw(`
        ALTER TABLE cards
            ADD CONSTRAINT cards_current_stamps_check CHECK (current_stamps >= 0),
            ADD CONSTRAINT cards_rewards_redeemed_check CHECK (rewards_redeemed >= 0),
            ADD CONSTRAINT cards_status_check CHECK (status IN ('active', 'blocked'))
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('cards');
}
