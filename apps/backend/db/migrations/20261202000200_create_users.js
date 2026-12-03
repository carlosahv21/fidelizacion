// Usuarios del panel: superadmin (plataforma), owner (dueño) y staff (empleado).
// Los clientes finales NO son usuarios: no inician sesión (ver customers).

export async function up(knex) {
    await knex.schema.createTable('users', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        // NULL solo para superadmin (ver users_role_merchant_check).
        table.uuid('merchant_id').nullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.string('role', 20).notNullable();
        table.string('name', 120).notNullable();
        table.string('email', 255).notNullable();
        // Se llena en FID-11 (registro y autenticación).
        table.string('password_hash', 255).nullable();
        table.boolean('is_active').notNullable().defaultTo(true);
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

        table.index(['merchant_id']);
        // Destino de FKs compuestas (merchant_id, user_id) desde otras tablas.
        table.unique(['merchant_id', 'id']);
    });

    await knex.raw(`
        ALTER TABLE users
            ADD CONSTRAINT users_role_check CHECK (role IN ('superadmin', 'owner', 'staff')),
            ADD CONSTRAINT users_role_merchant_check CHECK ((role = 'superadmin') = (merchant_id IS NULL))
    `);

    // Correo único sin importar mayúsculas.
    await knex.raw('CREATE UNIQUE INDEX users_email_lower_unique ON users (LOWER(email))');
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('users');
}
