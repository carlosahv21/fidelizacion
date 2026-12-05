// FID-26: migración de tarjetas físicas. Los sellos que el cliente traía en su
// tarjeta de cartón se pasan a la digital como un movimiento 'migration'
// (con foto y nota opcionales como respaldo).

export async function up(knex) {
    await knex.raw(`
        ALTER TABLE card_transactions
            DROP CONSTRAINT card_transactions_type_check,
            DROP CONSTRAINT card_transactions_quantity_check
    `);
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_type_check CHECK (
                type IN ('stamp', 'redemption', 'adjustment', 'expiration', 'migration')
            ),
            ADD CONSTRAINT card_transactions_quantity_check CHECK (
                (type IN ('stamp', 'redemption', 'expiration', 'migration') AND quantity > 0)
                OR (type = 'adjustment' AND quantity <> 0)
            )
    `);
    await knex.schema.alterTable('card_transactions', (table) => {
        // Foto del cartón (ruta en el almacenamiento privado, no pública).
        table.string('photo_path', 255).nullable();
    });
}

export async function down(knex) {
    await knex.schema.alterTable('card_transactions', (table) => {
        table.dropColumn('photo_path');
    });
    // Si ya hay migraciones, el down falla a propósito: son historial.
    await knex.raw(`
        ALTER TABLE card_transactions
            DROP CONSTRAINT card_transactions_type_check,
            DROP CONSTRAINT card_transactions_quantity_check
    `);
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_type_check CHECK (type IN ('stamp', 'redemption', 'adjustment', 'expiration')),
            ADD CONSTRAINT card_transactions_quantity_check CHECK (
                (type IN ('stamp', 'redemption', 'expiration') AND quantity > 0)
                OR (type = 'adjustment' AND quantity <> 0)
            )
    `);
}
