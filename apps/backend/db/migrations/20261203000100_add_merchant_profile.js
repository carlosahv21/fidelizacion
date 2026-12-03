// FID-12: perfil del establecimiento. El slug NO cambia al renombrar el comercio
// (los QR impresos apuntan a él).

export async function up(knex) {
    await knex.schema.alterTable('merchants', (table) => {
        table.string('category', 30).nullable();
        table.string('phone', 10).nullable();
        table.string('address', 200).nullable();
        table.string('city', 80).notNullable().defaultTo('Bogotá');
        table.string('instagram', 30).nullable();
        table.string('brand_color', 7).notNullable().defaultTo('#6A4CE0');
        // Ruta relativa dentro de STORAGE_DIR (p. ej. logos/<id>-<ts>.png)
        table.string('logo_path', 255).nullable();
    });

    await knex.raw(`
        ALTER TABLE merchants
            ADD CONSTRAINT merchants_category_check CHECK (
                category IS NULL OR category IN
                ('cafeteria', 'restaurante', 'panaderia', 'barberia', 'salon_unas', 'peluqueria', 'otro')
            ),
            ADD CONSTRAINT merchants_brand_color_check CHECK (brand_color ~ '^#[0-9A-Fa-f]{6}$')
    `);
}

export async function down(knex) {
    await knex.raw(`
        ALTER TABLE merchants
            DROP CONSTRAINT IF EXISTS merchants_category_check,
            DROP CONSTRAINT IF EXISTS merchants_brand_color_check
    `);
    await knex.schema.alterTable('merchants', (table) => {
        table.dropColumns('category', 'phone', 'address', 'city', 'instagram', 'brand_color', 'logo_path');
    });
}
