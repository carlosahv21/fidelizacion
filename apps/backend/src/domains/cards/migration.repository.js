// Migración de tarjetas físicas (FID-26): los sellos del cartón pasan a la tarjeta
// digital una sola vez. Se deshace en 5 minutos como un sello; después, solo el
// dueño la corrige (la diferencia queda como ajuste).
import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import AppError from '#shared/utils/AppError.js';
import { CARD_STATUS, TRANSACTION_TYPES, formatShortDate, stampsLabel } from '@rebono/shared';
import { UNDO_WINDOW_MINUTES, findByIdempotencyKey, ownCardFlag } from './cards.repository.js';

/** La migración vigente de la tarjeta (no deshecha), con quién la hizo. */
function activeMigration(merchantId, cardId, trx) {
    return scoped('card_transactions as t', merchantId, trx)
        .leftJoin('users as u', function joinUser() {
            this.on('u.id', 't.user_id').andOn('u.merchant_id', 't.merchant_id');
        })
        .where({ 't.card_id': cardId, 't.type': TRANSACTION_TYPES.MIGRATION })
        .whereNotExists(function undone() {
            this.select(trx.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
        })
        .first('t.id', 't.quantity', 't.created_at', 't.user_id', 'u.name as user_name');
}

/** Sellos migrados hoy vigentes: la migración más sus correcciones. */
async function migratedTotal(merchantId, migration, trx) {
    const row = await scoped('card_transactions', merchantId, trx)
        .where({ type: TRANSACTION_TYPES.ADJUSTMENT })
        .whereRaw("metadata->>'correctsMigration' = ?", [migration.id])
        .sum('quantity as total')
        .first();
    return migration.quantity + Number(row?.total ?? 0);
}

/** Campos de la tarjeta al llegar (o dejar de llegar) al premio. */
function completionFields(trx, program, before, after, wasCompleted) {
    if (after >= program.stamps_required && !wasCompleted) {
        return {
            completed_at: trx.fn.now(),
            reward_expires_at: program.reward_expiry_days ? trx.raw('now() + make_interval(days => ?)', [program.reward_expiry_days]) : null,
        };
    }
    if (after < program.stamps_required && wasCompleted) return { completed_at: null, reward_expires_at: null };
    return {};
}

async function lockCard(merchantId, cardId, trx) {
    const card = await scoped('cards', merchantId, trx)
        .where({ id: cardId })
        .forUpdate()
        .first('id', 'program_id', 'current_stamps', 'status', 'completed_at', 'cycle');
    if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');
    const program = await scoped('loyalty_programs', merchantId, trx)
        .where({ id: card.program_id })
        .first('stamps_required', 'reward_expiry_days');
    return { card, program };
}

/** Estado de migración de una tarjeta, para el panel. */
export async function migrationStatus(merchantId, cardId) {
    const migration = await activeMigration(merchantId, cardId, knex);
    if (!migration) return null;
    return {
        transactionId: migration.id,
        quantity: await migratedTotal(merchantId, migration, knex),
        at: migration.created_at,
        by: migration.user_name ?? null,
    };
}

/**
 * Pasa los sellos del cartón. Una sola vez por tarjeta, de 1 hasta lo que le falta
 * para el premio. No gasta el límite del día ni cuenta como visita.
 */
export function migrateStamps(merchantId, cardId, quantity, actor, { origin = null, note = null, photoPath = null, idempotencyKey = null } = {}) {
    return knex.transaction(async (trx) => {
        const { card, program } = await lockCard(merchantId, cardId, trx);

        const repeated = await findByIdempotencyKey(merchantId, idempotencyKey, trx);
        if (repeated) {
            if (repeated.card_id !== cardId || repeated.type !== TRANSACTION_TYPES.MIGRATION) {
                throw new AppError('Esta operación ya se registró para otra tarjeta. Vuelve a buscarla.', 409, 'IDEMPOTENCY_CONFLICT');
            }
            return {
                transactionId: repeated.id,
                undoableUntil: new Date(new Date(repeated.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
                cardId,
                migrated: repeated.quantity,
                currentStamps: card.current_stamps,
                stampsRequired: program.stamps_required,
                completed: card.current_stamps >= program.stamps_required,
                replayed: true,
            };
        }

        if (card.status !== CARD_STATUS.ACTIVE) throw new AppError('La tarjeta está bloqueada', 409, 'CARD_BLOCKED');

        const existing = await activeMigration(merchantId, cardId, trx);
        if (existing) {
            throw new AppError(
                `Esta tarjeta ya recibió ${stampsLabel(existing.quantity)} de su tarjeta física el ${formatShortDate(existing.created_at).slice(0, 5)}${
                    existing.user_name ? ` (${existing.user_name})` : ''
                }. Si hay un error, el dueño puede corregirlo.`,
                409,
                'ALREADY_MIGRATED'
            );
        }

        // Solo para quien empieza con la tarjeta digital: si ya canjeó o se le venció un premio, no.
        if (card.cycle > 0) {
            throw new AppError(
                'Este cliente ya canjeó premios con su tarjeta digital: la migración solo es para clientes que empiezan con ella',
                409,
                'NOT_FIRST_CYCLE'
            );
        }

        const missing = program.stamps_required - card.current_stamps;
        if (missing <= 0) throw new AppError('La tarjeta ya tiene el premio listo: primero hay que canjearlo', 409, 'CARD_FULL');
        if (quantity > missing) {
            throw new AppError(
                `Le faltan ${stampsLabel(missing)} para el premio: puedes pasar hasta ${missing}`,
                400,
                'TOO_MANY_STAMPS'
            );
        }

        const flag = await ownCardFlag(merchantId, cardId, actor, 'pasar', trx);

        const currentStamps = card.current_stamps + quantity;
        const completed = currentStamps >= program.stamps_required;
        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: currentStamps,
                ...completionFields(trx, program, card.current_stamps, currentStamps, Boolean(card.completed_at)),
                updated_at: trx.fn.now(),
            });

        const [tx] = await trx('card_transactions')
            .insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.MIGRATION,
                quantity,
                user_id: actor.id,
                origin,
                note: note ? note.slice(0, 255) : null,
                photo_path: photoPath,
                idempotency_key: idempotencyKey,
                flag,
                // Para "Por revisar": la migración dejó el premio listo (cartón lleno).
                metadata: { completedCard: completed },
            })
            .returning(['id', 'created_at']);

        return {
            transactionId: tx.id,
            undoableUntil: new Date(new Date(tx.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
            cardId,
            migrated: quantity,
            currentStamps,
            stampsRequired: program.stamps_required,
            completed,
        };
    });
}

/** Deshacer la migración (5 minutos; quien la hizo o el dueño). */
export function undoMigration(merchantId, cardId, transactionId, user, { isOwner }) {
    return knex
        .transaction(async (trx) => {
            const { card, program } = await lockCard(merchantId, cardId, trx);
            const migration = await scoped('card_transactions', merchantId, trx)
                .where({ id: transactionId, card_id: cardId, type: TRANSACTION_TYPES.MIGRATION })
                .first('id', 'quantity', 'user_id', 'created_at', trx.raw(`created_at > now() - interval '${UNDO_WINDOW_MINUTES} minutes' AS undoable`));
            if (!migration) throw new AppError('No encontramos esa migración', 404, 'NOT_FOUND');

            const undone = await scoped('card_transactions', merchantId, trx).where({ reverses_transaction_id: migration.id }).first('id');
            if (undone) throw new AppError('Esta migración ya se deshizo', 409, 'ALREADY_UNDONE');
            if (!migration.undoable) {
                throw new AppError(
                    `Ya pasaron más de ${UNDO_WINDOW_MINUTES} minutos: el dueño puede corregirla con "Corregir migración"`,
                    409,
                    'UNDO_EXPIRED'
                );
            }
            if (!isOwner && migration.user_id !== user.id) {
                throw new AppError('Solo quien pasó los sellos o el dueño pueden deshacerlo', 403, 'NOT_ALLOWED');
            }

            const later = await scoped('card_transactions as t', merchantId, trx)
                .where('t.card_id', cardId)
                .whereIn('t.type', [TRANSACTION_TYPES.REDEMPTION, TRANSACTION_TYPES.EXPIRATION])
                .where('t.created_at', '>', migration.created_at)
                .whereNotExists(function reversed() {
                    this.select(trx.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
                })
                .first('t.id');
            if (later) throw new AppError('Después de la migración el premio ya se canjeó o venció: no se puede deshacer', 409, 'CARD_CYCLE_CHANGED');

            if ((await migratedTotal(merchantId, migration, trx)) !== migration.quantity) {
                throw new AppError('Esta migración ya se corrigió: usa "Corregir migración"', 409, 'ALREADY_CORRECTED');
            }

            const remaining = card.current_stamps - migration.quantity;
            if (remaining < 0) throw new AppError('La tarjeta no tiene suficientes sellos para deshacer la migración', 409, 'NOT_ENOUGH_STAMPS');

            await scoped('cards', merchantId, trx)
                .where({ id: cardId })
                .update({
                    current_stamps: remaining,
                    ...completionFields(trx, program, card.current_stamps, remaining, Boolean(card.completed_at)),
                    updated_at: trx.fn.now(),
                });
            await trx('card_transactions').insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.ADJUSTMENT,
                quantity: -migration.quantity,
                user_id: user.id,
                note: 'Deshacer migración',
                reverses_transaction_id: migration.id,
            });
            return { cardId, removed: migration.quantity, currentStamps: remaining, stampsRequired: program.stamps_required };
        })
        .catch((err) => {
            if (err.code === '23505') throw new AppError('Esta migración ya se deshizo', 409, 'ALREADY_UNDONE');
            throw err;
        });
}

/**
 * Corregir la migración (solo dueño): deja `quantity` como los sellos correctos
 * del cartón. La diferencia se registra como ajuste con nota.
 */
export function correctMigration(merchantId, cardId, quantity, user, note) {
    return knex.transaction(async (trx) => {
        const { card, program } = await lockCard(merchantId, cardId, trx);
        const migration = await activeMigration(merchantId, cardId, trx);
        if (!migration) throw new AppError('Esta tarjeta no tiene una migración para corregir', 404, 'NO_MIGRATION');

        const before = await migratedTotal(merchantId, migration, trx);
        const diff = quantity - before;
        if (diff === 0) throw new AppError(`La migración ya tiene ${stampsLabel(before)}`, 400, 'NO_CHANGE');

        const currentStamps = card.current_stamps + diff;
        if (currentStamps < 0) {
            throw new AppError(`La tarjeta solo tiene ${stampsLabel(card.current_stamps)}: no se pueden quitar ${Math.abs(diff)}`, 409, 'NOT_ENOUGH_STAMPS');
        }
        if (currentStamps > program.stamps_required) {
            throw new AppError(
                `Con esa corrección la tarjeta quedaría con ${currentStamps} de ${program.stamps_required} sellos. Canjea primero el premio o pon un número menor.`,
                409,
                'TOO_MANY_STAMPS'
            );
        }

        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: currentStamps,
                ...completionFields(trx, program, card.current_stamps, currentStamps, Boolean(card.completed_at)),
                updated_at: trx.fn.now(),
            });
        await trx('card_transactions').insert({
            merchant_id: merchantId,
            card_id: cardId,
            type: TRANSACTION_TYPES.ADJUSTMENT,
            quantity: diff,
            user_id: user.id,
            note: `Corrección de migración (${before} → ${quantity})${note ? `: ${note}` : ''}`.slice(0, 255),
            metadata: { correctsMigration: migration.id },
        });
        return {
            cardId,
            before,
            after: quantity,
            currentStamps,
            stampsRequired: program.stamps_required,
            completed: currentStamps >= program.stamps_required,
        };
    });
}

/** Foto del cartón de un movimiento (para mostrarla con sesión iniciada). */
export function migrationPhotoPath(merchantId, cardId, transactionId) {
    return scoped('card_transactions', merchantId)
        .where({ id: transactionId, card_id: cardId, type: TRANSACTION_TYPES.MIGRATION })
        .first('photo_path');
}
