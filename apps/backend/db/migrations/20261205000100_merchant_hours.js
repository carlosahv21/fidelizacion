// FID-25: horario de atención del comercio, para avisar de sellos fuera de horario.
// Opcional: sin horario se toma de 6:00 a. m. a 10:00 p. m.

export async function up(knex) {
    await knex.schema.alterTable('merchants', (table) => {
        table.time('opening_time').nullable();
        table.time('closing_time').nullable();
    });
}

export async function down(knex) {
    await knex.schema.alterTable('merchants', (table) => {
        table.dropColumn('opening_time');
        table.dropColumn('closing_time');
    });
}
