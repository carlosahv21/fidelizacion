// FID-14: diseño del programa. design_version sube con cada cambio que altera
// el banner, para que Google Wallet vuelva a descargar la imagen.

export async function up(knex) {
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.string('template', 30).notNullable().defaultTo('generica');
        table.string('stamp_icon', 30).notNullable().defaultTo('estrella');
        table.integer('design_version').notNullable().defaultTo(1);
    });

    await knex.raw(`
        ALTER TABLE loyalty_programs
            ADD CONSTRAINT loyalty_programs_template_check CHECK (
                template IN ('cafeteria', 'restaurante', 'panaderia', 'barberia', 'unas', 'generica')
            ),
            ADD CONSTRAINT loyalty_programs_stamp_icon_check CHECK (
                stamp_icon IN ('taza', 'tijera', 'unas', 'pan', 'plato', 'estrella', 'corazon', 'check')
            )
    `);
}

export async function down(knex) {
    await knex.raw(`
        ALTER TABLE loyalty_programs
            DROP CONSTRAINT IF EXISTS loyalty_programs_template_check,
            DROP CONSTRAINT IF EXISTS loyalty_programs_stamp_icon_check
    `);
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.dropColumns('template', 'stamp_icon', 'design_version');
    });
}
