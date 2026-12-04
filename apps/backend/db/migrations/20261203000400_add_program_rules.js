// FID-15: reglas de fidelización.
//
// loyalty_programs
//   stamp_mode          visit (1 sello por visita) | purchase (1 sello por compra)
//   max_stamps_per_day  límite diario por cliente; por visita siempre es 1
//   reward_expiry_days  días para reclamar el premio al completar; NULL = no vence
//   conditions          texto libre que ve el cliente en el detalle del pase
//
// cards
//   completed_at        cuándo se completó (NULL mientras no está completa)
//   reward_expires_at   hasta cuándo puede reclamar el premio (NULL = no vence)
//   cycle               vuelta de la tarjeta: sube al vencer el premio (y al canjearlo,
//                       FID-23). Las notificaciones se envían una vez por vuelta.
//
// card_transactions acepta 'expiration' (sellos perdidos por premio vencido).
// wallet_notifications registra cada notificación push enviada a Google Wallet.
//
// Los valores van escritos aquí (no importados de @rebono/shared): una migración
// aplicada queda congelada aunque las constantes cambien después.

export async function up(knex) {
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.string('stamp_mode', 20).notNullable().defaultTo('visit');
        table.integer('max_stamps_per_day').notNullable().defaultTo(1);
        table.integer('reward_expiry_days').nullable();
        table.string('conditions', 300).nullable();
    });

    // Programas existentes: las reglas que sugiere su plantilla y 30 días de plazo.
    await knex('loyalty_programs')
        .whereIn('template', ['cafeteria', 'restaurante', 'panaderia'])
        .update({ stamp_mode: 'purchase', max_stamps_per_day: 5 });
    await knex('loyalty_programs').update({ reward_expiry_days: 30 });

    await knex.raw(`
        ALTER TABLE loyalty_programs
            ADD CONSTRAINT loyalty_programs_stamp_mode_check CHECK (stamp_mode IN ('visit', 'purchase')),
            ADD CONSTRAINT loyalty_programs_max_per_day_check CHECK (
                max_stamps_per_day BETWEEN 1 AND 20
                AND (stamp_mode = 'purchase' OR max_stamps_per_day = 1)
            ),
            ADD CONSTRAINT loyalty_programs_reward_expiry_check CHECK (
                reward_expiry_days IS NULL OR reward_expiry_days BETWEEN 1 AND 365
            )
    `);

    await knex.schema.alterTable('cards', (table) => {
        table.timestamp('completed_at', { useTz: true }).nullable();
        table.timestamp('reward_expires_at', { useTz: true }).nullable();
        table.integer('cycle').notNullable().defaultTo(0);
    });

    await knex.raw('ALTER TABLE cards ADD CONSTRAINT cards_cycle_check CHECK (cycle >= 0)');
    await knex.raw(`
        CREATE INDEX cards_reward_expires_at_idx ON cards (reward_expires_at)
            WHERE reward_expires_at IS NOT NULL
    `);

    // Tarjetas que ya estaban completas: su plazo empieza a contar hoy.
    await knex.raw(`
        UPDATE cards c
           SET completed_at = now(),
               reward_expires_at = CASE
                   WHEN p.reward_expiry_days IS NULL THEN NULL
                   ELSE now() + make_interval(days => p.reward_expiry_days)
               END
          FROM loyalty_programs p
         WHERE p.id = c.program_id
           AND c.current_stamps >= p.stamps_required
    `);

    await knex.raw(`
        ALTER TABLE card_transactions
            DROP CONSTRAINT card_transactions_type_check,
            DROP CONSTRAINT card_transactions_quantity_check
    `);
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_type_check CHECK (
                type IN ('stamp', 'redemption', 'adjustment', 'expiration')
            ),
            ADD CONSTRAINT card_transactions_quantity_check CHECK (
                (type IN ('stamp', 'redemption', 'expiration') AND quantity > 0)
                OR (type = 'adjustment' AND quantity <> 0)
            )
    `);
    // Para contar rápido los sellos del día de una tarjeta.
    await knex.raw(`
        CREATE INDEX card_transactions_daily_stamps_idx ON card_transactions (card_id, created_at)
            WHERE type = 'stamp'
    `);

    await knex.schema.createTable('wallet_notifications', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('merchant_id').notNullable()
            .references('id').inTable('merchants').onDelete('RESTRICT');
        table.uuid('card_id').notNullable();
        // reward_ready: completó la tarjeta · reward_expiring: el premio vence pronto
        table.string('kind', 30).notNullable();
        table.integer('cycle').notNullable();
        // pending: reservada (evita duplicados) · sent · failed
        table.string('status', 20).notNullable().defaultTo('pending');
        table.string('error', 255).nullable();
        table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
        table.timestamp('sent_at', { useTz: true }).nullable();

        table.foreign(['merchant_id', 'card_id'])
            .references(['merchant_id', 'id']).inTable('cards').onDelete('RESTRICT');

        table.index(['merchant_id']);
        // Una notificación de cada tipo por vuelta de la tarjeta.
        table.unique(['card_id', 'kind', 'cycle']);
    });

    await knex.raw(`
        ALTER TABLE wallet_notifications
            ADD CONSTRAINT wallet_notifications_kind_check CHECK (kind IN ('reward_ready', 'reward_expiring')),
            ADD CONSTRAINT wallet_notifications_status_check CHECK (status IN ('pending', 'sent', 'failed'))
    `);
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('wallet_notifications');

    await knex.raw('DROP INDEX IF EXISTS card_transactions_daily_stamps_idx');
    await knex.raw(`
        ALTER TABLE card_transactions
            DROP CONSTRAINT card_transactions_type_check,
            DROP CONSTRAINT card_transactions_quantity_check
    `);
    // Si ya hay movimientos 'expiration', el down falla a propósito: son historial.
    await knex.raw(`
        ALTER TABLE card_transactions
            ADD CONSTRAINT card_transactions_type_check CHECK (type IN ('stamp', 'redemption', 'adjustment')),
            ADD CONSTRAINT card_transactions_quantity_check CHECK (
                (type IN ('stamp', 'redemption') AND quantity > 0)
                OR (type = 'adjustment' AND quantity <> 0)
            )
    `);

    await knex.raw('DROP INDEX IF EXISTS cards_reward_expires_at_idx');
    await knex.raw('ALTER TABLE cards DROP CONSTRAINT IF EXISTS cards_cycle_check');
    await knex.schema.alterTable('cards', (table) => {
        table.dropColumns('completed_at', 'reward_expires_at', 'cycle');
    });

    await knex.raw(`
        ALTER TABLE loyalty_programs
            DROP CONSTRAINT IF EXISTS loyalty_programs_stamp_mode_check,
            DROP CONSTRAINT IF EXISTS loyalty_programs_max_per_day_check,
            DROP CONSTRAINT IF EXISTS loyalty_programs_reward_expiry_check
    `);
    await knex.schema.alterTable('loyalty_programs', (table) => {
        table.dropColumns('stamp_mode', 'max_stamps_per_day', 'reward_expiry_days', 'conditions');
    });
}
