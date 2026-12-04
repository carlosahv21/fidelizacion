// FID-17: enlace público de registro de clientes (el que va en el QR).
//
// Cada programa tiene UN enlace activo: <PUBLIC_WEB_URL>/r/<code>. El primero usa
// el slug del comercio (cafe-central); al regenerarlo el anterior queda revocado
// (no se borra) para poder decir "Este enlace ya no está activo" a quien escanee
// un QR viejo, y el nuevo es slug + sufijo (cafe-central-k7m2).

export async function up(knex) {
    await knex.schema.createTable('registration_links', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.uuid('program_id').notNullable();
        table.string('code', 80).notNullable().unique();
        table.boolean('active').notNullable().defaultTo(true);
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('revoked_at', { useTz: true }).nullable();

        // El programa debe ser del mismo comercio que el enlace.
        table.foreign(['merchant_id', 'program_id'])
            .references(['merchant_id', 'id']).inTable('loyalty_programs').onDelete('RESTRICT');

        table.index(['merchant_id']);
        table.unique(['merchant_id', 'id']);
    });

    await knex.raw(`
        ALTER TABLE registration_links
            ADD CONSTRAINT registration_links_code_check CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
            ADD CONSTRAINT registration_links_revoked_check CHECK (active OR revoked_at IS NOT NULL)
    `);

    // Un solo enlace activo por programa.
    await knex.raw(`
        CREATE UNIQUE INDEX registration_links_one_active_per_program
            ON registration_links (program_id) WHERE active
    `);

    // Programas activos que ya existen: su enlace es el slug del comercio.
    await knex.raw(`
        INSERT INTO registration_links (merchant_id, program_id, code)
        SELECT p.merchant_id, p.id, m.slug
          FROM loyalty_programs p
          JOIN merchants m ON m.id = p.merchant_id
         WHERE p.is_active
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('registration_links');
}
