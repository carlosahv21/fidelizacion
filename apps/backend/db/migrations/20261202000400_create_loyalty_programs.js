// Programa de fidelización: la plantilla de la tarjeta que define cada comercio
// (cuántos sellos, qué premio, colores y logo de la tarjeta en el Wallet).

export async function up(knex) {
    await knex.schema.createTable('loyalty_programs', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.string('name', 100).notNullable();
        table.integer('stamps_required').notNullable();
        table.string('reward_description', 255).notNullable();
        table.string('background_color', 7).notNullable().defaultTo('#111111');
        table.string('text_color', 7).notNullable().defaultTo('#FFFFFF');
        table.string('logo_url', 500).nullable();
        table.boolean('is_active').notNullable().defaultTo(true);
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

        table.index(['merchant_id']);
        table.unique(['merchant_id', 'id']);
    });

    await knex.raw(`
        ALTER TABLE loyalty_programs
            ADD CONSTRAINT loyalty_programs_stamps_check CHECK (stamps_required BETWEEN 1 AND 50),
            ADD CONSTRAINT loyalty_programs_bg_color_check CHECK (background_color ~ '^#[0-9A-Fa-f]{6}$'),
            ADD CONSTRAINT loyalty_programs_text_color_check CHECK (text_color ~ '^#[0-9A-Fa-f]{6}$')
    `);

    // Un solo programa activo por comercio en esta versión.
    await knex.raw(`
        CREATE UNIQUE INDEX loyalty_programs_one_active_per_merchant
            ON loyalty_programs (merchant_id) WHERE is_active
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('loyalty_programs');
}
