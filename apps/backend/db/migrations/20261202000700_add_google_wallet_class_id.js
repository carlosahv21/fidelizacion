// FID-9: id de la plantilla (LoyaltyClass) del programa en Google Wallet.
// Formato "<issuerId>.<program_id>". Se llena la primera vez que se emite una
// tarjeta del programa.

export async function up(knex) {
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.string('google_wallet_class_id', 255).nullable().unique();
    });
}

export async function down(knex) {
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.dropColumn('google_wallet_class_id');
    });
}
