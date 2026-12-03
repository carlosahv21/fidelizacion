// FID-13: seguridad de usuarios del panel.
//   must_change_password → la contraseña es temporal y debe cambiarse al entrar
//   session_version      → va dentro del JWT; subirla invalida todas las sesiones abiertas
//   last_login_at        → último ingreso, para la lista del equipo

export async function up(knex) {
    await knex.schema.alterTable('users', (table) => {
        table.boolean('must_change_password').notNullable().defaultTo(false);
        table.integer('session_version').notNullable().defaultTo(1);
        table.timestamp('last_login_at', { useTz: true }).nullable();
    });
}

export async function down(knex) {
    await knex.schema.alterTable('users', (table) => {
        table.dropColumns('must_change_password', 'session_version', 'last_login_at');
    });
}
