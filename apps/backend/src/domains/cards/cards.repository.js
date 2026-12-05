import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import AppError from '#shared/utils/AppError.js';
import {
    APP_TIMEZONE,
    CARD_STATUS,
    RECENT_STAMP_MINUTES,
    ROLES,
    STAMP_MODES,
    TRANSACTION_ORIGINS,
    TRANSACTION_TYPES,
    formatShortDate,
    stampsLabel,
} from '@rebono/shared';

// La tarjeta se filtra por comercio y los joins se atan además por merchant_id;
// las FKs compuestas ya garantizan que cliente y programa son del mismo comercio.
const baseQuery = (merchantId) =>
    scoped('cards as c', merchantId)
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .select(
            'c.id',
            'c.current_stamps',
            'c.rewards_redeemed',
            'c.status',
            'c.completed_at',
            'c.reward_expires_at',
            'c.cycle',
            'c.created_at',
            'cu.id as customer_id',
            'cu.name as customer_name',
            'p.id as program_id',
            'p.name as program_name',
            'p.stamps_required',
            'p.reward_description'
        );

export function listCards(merchantId) {
    return baseQuery(merchantId).orderBy('c.created_at', 'desc');
}

export function findCardById(merchantId, id) {
    return baseQuery(merchantId).where('c.id', id).first();
}

/** Todo lo que hace falta para emitir la tarjeta en un Wallet. */
export function findCardForWallet(merchantId, id) {
    return baseQuery(merchantId)
        .join('merchants as m', 'm.id', 'c.merchant_id')
        .select(
            'c.google_wallet_object_id',
            'm.name as merchant_name',
            'm.logo_path as merchant_logo_path',
            'p.background_color',
            'p.text_color',
            'p.logo_url',
            'p.google_wallet_class_id',
            'p.template',
            'p.stamp_icon',
            'p.design_version',
            'p.stamp_mode',
            'p.max_stamps_per_day',
            'p.reward_expiry_days',
            'p.conditions'
        )
        .where('c.id', id)
        .first();
}

/** Estado de sincronización con Wallet de una tarjeta (FID-20). */
export async function findCardSyncState(merchantId, cardId) {
    const row = await scoped('cards', merchantId)
        .where({ id: cardId })
        .first('google_wallet_object_id', 'wallet_sync_status', 'wallet_synced_at', 'wallet_sync_error');
    return toWalletSync(row);
}

/** null si el cliente no ha guardado la tarjeta en Wallet. */
export function toWalletSync(row) {
    if (!row?.google_wallet_object_id) return null;
    return { status: row.wallet_sync_status ?? 'ok', syncedAt: row.wallet_synced_at ?? null, error: row.wallet_sync_error ?? null };
}

export function setCardGoogleObjectId(merchantId, cardId, objectId) {
    return scoped('cards', merchantId)
        .where({ id: cardId })
        .update({ google_wallet_object_id: objectId, updated_at: knex.fn.now() });
}

/** Sellos que recibió la tarjeta hoy (día calendario en hora de Colombia). */
export async function stampsGivenToday(cardId, trx = knex) {
    // Sellos del día menos los deshechos (FID-22: ajustes negativos que apuntan a un sello).
    const row = await trx('card_transactions')
        .where({ card_id: cardId })
        .where(function stampsOrUndos() {
            // Solo los "deshacer" de sellos (negativos); los de un canje (FID-23) no son sellos del día.
            // (Ni los de una migración, FID-26: la migración no gasta el límite del día.)
            this.where('type', TRANSACTION_TYPES.STAMP).orWhere(function undo() {
                this.where('type', TRANSACTION_TYPES.ADJUSTMENT)
                    .where('quantity', '<', 0)
                    .whereIn('reverses_transaction_id', trx('card_transactions').select('id').where({ card_id: cardId, type: TRANSACTION_TYPES.STAMP }));
            });
        })
        .where('created_at', '>=', trx.raw("date_trunc('day', now() AT TIME ZONE ?) AT TIME ZONE ?", [APP_TIMEZONE, APP_TIMEZONE]))
        .sum('quantity as total')
        .first();
    return Math.max(0, Number(row?.total ?? 0));
}

/** Minutos que tiene el equipo para deshacer un sello (FID-22). */
export const UNDO_WINDOW_MINUTES = 5;

// ── Prevención de fraude (FID-25) ─────────────────────────────────────

const IDEMPOTENCY_CONFLICT = () =>
    new AppError('Esta operación ya se registró para otra tarjeta. Vuelve a escanear.', 409, 'IDEMPOTENCY_CONFLICT');

/** Movimiento ya registrado con esa clave (null si no hay clave o no existe). */
export function findByIdempotencyKey(merchantId, key, trx) {
    if (!key) return null;
    return scoped('card_transactions', merchantId, trx).where({ idempotency_key: key }).first('id', 'card_id', 'type', 'quantity', 'created_at');
}

/** Respuesta de un sello repetido: el estado actual de la tarjeta, sin sellar otra vez. */
async function replayedStamp(merchantId, card, repeated, trx) {
    const program = await scoped('loyalty_programs', merchantId, trx)
        .where({ id: card.program_id })
        .first('stamps_required', 'stamp_mode', 'max_stamps_per_day');
    return {
        transactionId: repeated.id,
        undoableUntil: new Date(new Date(repeated.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
        cardId: card.id,
        added: repeated.quantity,
        currentStamps: card.current_stamps,
        stampsRequired: program.stamps_required,
        completed: card.current_stamps >= program.stamps_required,
        rewardExpiresAt: card.reward_expires_at,
        stampsToday: await stampsGivenToday(card.id, trx),
        dailyMax: program.stamp_mode === STAMP_MODES.VISIT ? 1 : program.max_stamps_per_day,
        replayed: true,
    };
}

/** Último sello vigente (no deshecho) de los últimos RECENT_STAMP_MINUTES minutos, con quién lo dio. */
function recentStamp(merchantId, cardId, trx) {
    return scoped('card_transactions as t', merchantId, trx)
        .leftJoin('users as u', function joinUser() {
            this.on('u.id', 't.user_id').andOn('u.merchant_id', 't.merchant_id');
        })
        .where({ 't.card_id': cardId, 't.type': TRANSACTION_TYPES.STAMP })
        .where('t.created_at', '>', trx.raw('now() - make_interval(mins => ?)', [RECENT_STAMP_MINUTES]))
        .whereNotExists(function undone() {
            this.select(trx.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
        })
        .orderBy('t.created_at', 'desc')
        .first('t.created_at', 'u.name as user_name', trx.raw('extract(epoch FROM now() - t.created_at)::int AS seconds_ago'));
}

/**
 * ¿Quien sella o canjea es el cliente de la tarjeta? Se compara el celular del
 * miembro del equipo con el del cliente. Empleado → 403; dueño → 'self_stamp'.
 */
export async function ownCardFlag(merchantId, cardId, actor, verb, trx) {
    if (!actor?.id) return null;
    const row = await scoped('cards as c', merchantId, trx)
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('users as u', function joinUser() {
            this.on('u.merchant_id', 'c.merchant_id');
        })
        .where({ 'c.id': cardId, 'u.id': actor.id })
        .whereNotNull('u.phone')
        .whereRaw('u.phone = cu.phone')
        .first(trx.raw('1 AS own'));
    if (!row) return null;
    if (actor.role !== ROLES.OWNER) {
        throw new AppError(
            `Esta es tu propia tarjeta: no puedes ${verb}la tú. Pídele a otra persona del equipo que lo haga.`,
            403,
            'OWN_CARD'
        );
    }
    return 'self_stamp';
}

/**
 * Suma sellos a una tarjeta y registra el movimiento, en una transacción.
 * La fila de la tarjeta se bloquea (FOR UPDATE) para que dos sellos
 * simultáneos no pisen el conteo ni el límite diario. Nunca pasa del total del
 * programa: si se piden más de los que faltan, suma solo los que faltan.
 *
 * Reglas del programa (FID-15):
 *   - por visita: 1 sello por petición y 1 al día (400 ONE_STAMP_PER_VISIT).
 *   - límite diario: 409 DAILY_LIMIT_REACHED si ya no puede recibir los pedidos.
 *   - al completar: completed_at y, si hay plazo, reward_expires_at.
 *
 * Errores: 404 si la tarjeta no es del comercio, 409 si está bloqueada o completa.
 * @param {string|null} userId - Quién selló. null mientras no hay login (FID-11).
 */
export function addStamps(merchantId, cardId, quantity, actor = null, { origin = null, idempotencyKey = null, confirmRecent = false } = {}) {
    const userId = actor?.id ?? null;
    return knex.transaction(async (trx) => {
        const card = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .forUpdate()
            .first('id', 'program_id', 'current_stamps', 'status', 'google_wallet_object_id', 'reward_expires_at');

        if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

        // FID-25: la misma petición otra vez (doble toque, reintento) no vuelve a sellar.
        const repeated = await findByIdempotencyKey(merchantId, idempotencyKey, trx);
        if (repeated) {
            if (repeated.card_id !== cardId || repeated.type !== TRANSACTION_TYPES.STAMP) throw IDEMPOTENCY_CONFLICT();
            return replayedStamp(merchantId, card, repeated, trx);
        }

        if (card.status !== CARD_STATUS.ACTIVE) {
            throw new AppError('La tarjeta está bloqueada', 409, 'CARD_BLOCKED');
        }

        const program = await scoped('loyalty_programs', merchantId, trx)
            .where({ id: card.program_id })
            .first('stamps_required', 'design_version', 'stamp_mode', 'max_stamps_per_day', 'reward_expiry_days');

        const missing = program.stamps_required - card.current_stamps;
        if (missing <= 0) {
            throw new AppError('La tarjeta ya está completa: falta redimir el premio', 409, 'CARD_FULL');
        }

        if (program.stamp_mode === STAMP_MODES.VISIT && quantity > 1) {
            throw new AppError('Este programa da 1 sello por visita', 400, 'ONE_STAMP_PER_VISIT');
        }

        const dailyMax = program.stamp_mode === STAMP_MODES.VISIT ? 1 : program.max_stamps_per_day;
        const today = await stampsGivenToday(cardId, trx);
        const leftToday = dailyMax - today;
        if (leftToday <= 0) {
            throw new AppError(`Este cliente ya recibió ${stampsLabel(today)} hoy`, 409, 'DAILY_LIMIT_REACHED');
        }

        const added = Math.min(quantity, missing);
        if (added > leftToday) {
            throw new AppError(
                `Este cliente ya recibió ${stampsLabel(today)} hoy: solo puede recibir ${stampsLabel(leftToday)} más`,
                409,
                'DAILY_LIMIT_REACHED'
            );
        }

        // FID-25: sello hace menos de 2 minutos. El empleado debe esperar; el dueño confirma.
        const isOwner = actor?.role === ROLES.OWNER;
        if (!isOwner || !confirmRecent) {
            const recent = await recentStamp(merchantId, cardId, trx);
            if (recent) {
                const minutes = Math.max(0, Math.floor(recent.seconds_ago / 60));
                const when = minutes === 0 ? 'hace menos de 1 minuto' : `hace ${minutes} minuto${minutes === 1 ? '' : 's'}`;
                const data = { lastStampAt: recent.created_at, minutesAgo: minutes, by: recent.user_name ?? null };
                if (!isOwner) {
                    throw Object.assign(
                        new AppError(
                            `Esta tarjeta recibió un sello ${when}. Espera ${RECENT_STAMP_MINUTES} minutos o pídele al dueño que lo dé.`,
                            409,
                            'RECENT_STAMP_BLOCKED'
                        ),
                        { data }
                    );
                }
                throw Object.assign(new AppError(`Esta tarjeta recibió un sello ${when}`, 409, 'RECENT_STAMP'), { data });
            }
        }

        // FID-25: nadie del equipo se sella a sí mismo; el dueño sí, pero queda marcado.
        const flag = await ownCardFlag(merchantId, cardId, actor, 'sellar', trx);

        const currentStamps = card.current_stamps + added;
        const completed = currentStamps === program.stamps_required;

        const [updated] = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: currentStamps,
                last_stamp_at: trx.fn.now(),
                ...(completed
                    ? {
                          completed_at: trx.fn.now(),
                          reward_expires_at: program.reward_expiry_days
                              ? trx.raw('now() + make_interval(days => ?)', [program.reward_expiry_days])
                              : null,
                      }
                    : {}),
                updated_at: trx.fn.now(),
            })
            .returning(['reward_expires_at']);

        const [transaction] = await trx('card_transactions')
            .insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.STAMP,
                quantity: added,
                user_id: userId,
                origin,
                idempotency_key: idempotencyKey,
                flag,
            })
            .returning(['id', 'created_at']);

        return {
            transactionId: transaction.id,
            undoableUntil: new Date(new Date(transaction.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
            cardId,
            added,
            currentStamps,
            stampsRequired: program.stamps_required,
            completed,
            rewardExpiresAt: updated.reward_expires_at,
            stampsToday: today + added,
            dailyMax,
        };
    });
}

// ── Vencimiento de premios (FID-15) ───────────────────────────────────
// El proceso programado recorre TODOS los comercios: estas dos funciones lo
// dicen en el nombre y solo devuelven ids; cada cambio se hace después con
// funciones acotadas por comercio.

/** Tarjetas de cualquier comercio con el premio vencido sin reclamar. */
export function listExpiredRewardsAllMerchants(limit = 500) {
    // Las bloqueadas (cliente en la papelera) no vencen: si lo restauran, vence entonces.
    return knex('cards')
        .where('status', CARD_STATUS.ACTIVE)
        .whereNotNull('reward_expires_at')
        .where('reward_expires_at', '<=', knex.fn.now())
        .orderBy('reward_expires_at')
        .limit(limit)
        .select('id', 'merchant_id');
}

/**
 * Tarjetas de cualquier comercio cuyo premio vence en los próximos `days` días,
 * que llevan al menos un día completas y aún no recibieron el recordatorio.
 */
export function listRewardsToRemindAllMerchants(days, limit = 500) {
    return knex('cards as c')
        .where('c.status', CARD_STATUS.ACTIVE)
        .whereNotNull('c.google_wallet_object_id')
        .whereNotNull('c.reward_expires_at')
        .where('c.reward_expires_at', '>', knex.fn.now())
        .where('c.reward_expires_at', '<=', knex.raw('now() + make_interval(days => ?)', [days]))
        .where('c.completed_at', '<=', knex.raw("now() - interval '1 day'"))
        .whereNotExists(function sent() {
            this.select(knex.raw('1'))
                .from('wallet_notifications as n')
                .whereRaw('n.card_id = c.id')
                .whereRaw('n.cycle = c.cycle')
                .where('n.kind', 'reward_expiring');
        })
        .limit(limit)
        .select('c.id', 'c.merchant_id');
}

/**
 * Vence el premio: la tarjeta vuelve a 0, empieza otra vuelta y queda el
 * movimiento 'expiration' con los sellos perdidos. Devuelve false si ya no
 * correspondía (alguien la canjeó o la cambió mientras tanto).
 */
export function expireReward(merchantId, cardId) {
    return knex.transaction(async (trx) => {
        const card = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .whereNotNull('reward_expires_at')
            .where('reward_expires_at', '<=', trx.fn.now())
            .forUpdate()
            .first('id', 'current_stamps');
        if (!card) return false;

        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: 0,
                completed_at: null,
                reward_expires_at: null,
                cycle: trx.raw('cycle + 1'),
                updated_at: trx.fn.now(),
            });

        if (card.current_stamps > 0) {
            await trx('card_transactions').insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.EXPIRATION,
                quantity: card.current_stamps,
                user_id: null,
                origin: TRANSACTION_ORIGINS.SYSTEM,
                note: 'Premio vencido sin reclamar',
            });
        }
        return true;
    });
}

// ── Escáner (FID-21) ──────────────────────────────────────────────────

/** Tarjetas del comercio cuyo id empieza por `prefix` (código corto). Máximo 2: basta para saber si es ambiguo. */
export function findCardIdsByPrefix(merchantId, prefix) {
    return scoped('cards', merchantId)
        .whereRaw('id::text LIKE ?', [`${prefix}%`])
        .limit(2)
        .pluck('id');
}

/**
 * ¿Existe en CUALQUIER comercio una tarjeta con ese id o prefijo? Solo responde
 * sí o no (para decir "no es de tu comercio"); no devuelve ningún dato de ella.
 */
export async function cardExistsInAnyMerchant({ id, prefix }) {
    const query = knex('cards');
    if (id) query.where({ id });
    else query.whereRaw('id::text LIKE ?', [`${prefix}%`]);
    return Boolean(await query.first(knex.raw('1 as found')));
}

/** Todo lo que el escáner muestra de una tarjeta del comercio. */
export function findCardForScan(merchantId, cardId) {
    return scoped('cards as c', merchantId)
        .join('customers as cu', function joinCustomer() {
            this.on('cu.id', 'c.customer_id').andOn('cu.merchant_id', 'c.merchant_id');
        })
        .join('loyalty_programs as p', function joinProgram() {
            this.on('p.id', 'c.program_id').andOn('p.merchant_id', 'c.merchant_id');
        })
        .where('c.id', cardId)
        .first(
            'c.id',
            'c.current_stamps',
            'c.status',
            'c.completed_at',
            'c.reward_expires_at',
            'c.last_stamp_at',
            'c.cycle',
            'c.rewards_redeemed',
            'cu.id as customer_id',
            'cu.name as customer_name',
            'cu.phone as customer_phone',
            'cu.deleted_at as customer_deleted_at',
            'p.is_active as program_active',
            'p.name as program_name',
            'p.stamps_required',
            'p.reward_description',
            'p.template',
            'p.background_color',
            'p.stamp_icon',
            'p.stamp_mode',
            'p.max_stamps_per_day',
            'p.reward_expiry_days',
            'p.conditions'
        );
}

// ── Deshacer un sello (FID-22) ────────────────────────────────────────

/**
 * Deshace un sello dentro de los 5 minutos: ajuste negativo vinculado al sello
 * (nada se borra). Si ese sello había completado la tarjeta, ya no lo está.
 * @param {{ id: string, role: string }} user  quien deshace: el que selló o el dueño
 */
export function undoStamp(merchantId, cardId, transactionId, user, { isOwner }) {
    return knex
        .transaction(async (trx) => {
            const card = await scoped('cards', merchantId, trx)
                .where({ id: cardId })
                .forUpdate()
                .first('id', 'program_id', 'current_stamps', 'completed_at');
            if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

            const stamp = await scoped('card_transactions', merchantId, trx)
                .where({ id: transactionId, card_id: cardId, type: TRANSACTION_TYPES.STAMP })
                .first(
                    'id',
                    'quantity',
                    'user_id',
                    'created_at',
                    trx.raw(`created_at > now() - interval '${UNDO_WINDOW_MINUTES} minutes' AS undoable`)
                );
            if (!stamp) throw new AppError('No encontramos ese sello', 404, 'NOT_FOUND');

            const undone = await scoped('card_transactions', merchantId, trx).where({ reverses_transaction_id: stamp.id }).first('id');
            if (undone) throw new AppError('Este sello ya se deshizo', 409, 'ALREADY_UNDONE');

            if (!stamp.undoable) {
                throw new AppError(`Ya pasaron más de ${UNDO_WINDOW_MINUTES} minutos: este sello no se puede deshacer`, 409, 'UNDO_EXPIRED');
            }
            if (!isOwner && stamp.user_id !== user.id) {
                throw new AppError('Solo quien dio el sello o el dueño pueden deshacerlo', 403, 'NOT_ALLOWED');
            }

            // Si después se canjeó o venció el premio, la tarjeta ya empezó otra vuelta.
            const later = await scoped('card_transactions as t', merchantId, trx)
                .where('t.card_id', cardId)
                .whereIn('t.type', [TRANSACTION_TYPES.REDEMPTION, TRANSACTION_TYPES.EXPIRATION])
                .where('t.created_at', '>', stamp.created_at)
                // Un canje que se deshizo no cuenta (FID-23).
                .whereNotExists(function reversed() {
                    this.select(trx.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
                })
                .first('t.id');
            if (later) throw new AppError('Después de este sello el premio ya se canjeó o venció: no se puede deshacer', 409, 'CARD_CYCLE_CHANGED');

            const remaining = card.current_stamps - stamp.quantity;
            if (remaining < 0) throw new AppError('La tarjeta no tiene suficientes sellos para deshacer este', 409, 'NOT_ENOUGH_STAMPS');

            const program = await scoped('loyalty_programs', merchantId, trx).where({ id: card.program_id }).first('stamps_required');

            await scoped('cards', merchantId, trx)
                .where({ id: cardId })
                .update({
                    current_stamps: remaining,
                    ...(card.completed_at && remaining < program.stamps_required ? { completed_at: null, reward_expires_at: null } : {}),
                    updated_at: trx.fn.now(),
                });

            await trx('card_transactions').insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.ADJUSTMENT,
                quantity: -stamp.quantity,
                user_id: user.id,
                note: 'Deshacer sello',
                reverses_transaction_id: stamp.id,
            });

            return { cardId, removed: stamp.quantity, currentStamps: remaining, stampsRequired: program.stamps_required };
        })
        .catch((err) => {
            // Dos "deshacer" al mismo tiempo: el índice único deja pasar solo uno.
            if (err.code === '23505') throw new AppError('Este sello ya se deshizo', 409, 'ALREADY_UNDONE');
            throw err;
        });
}

// ── Quitar sellos tras revisar una alerta (FID-25) ────────────────────

/**
 * El dueño quita sellos de una tarjeta (p. ej. sellos regalados). Queda un ajuste
 * negativo con la nota en el historial; si baja del premio, el premio deja de estar listo.
 */
export function removeStamps(merchantId, cardId, quantity, userId, note) {
    return knex.transaction(async (trx) => {
        const card = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .forUpdate()
            .first('id', 'program_id', 'current_stamps', 'completed_at');
        if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');
        if (quantity > card.current_stamps) {
            throw new AppError(`La tarjeta solo tiene ${stampsLabel(card.current_stamps)}`, 409, 'NOT_ENOUGH_STAMPS');
        }
        const program = await scoped('loyalty_programs', merchantId, trx).where({ id: card.program_id }).first('stamps_required');
        const remaining = card.current_stamps - quantity;

        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: remaining,
                ...(card.completed_at && remaining < program.stamps_required ? { completed_at: null, reward_expires_at: null } : {}),
                updated_at: trx.fn.now(),
            });
        await trx('card_transactions').insert({
            merchant_id: merchantId,
            card_id: cardId,
            type: TRANSACTION_TYPES.ADJUSTMENT,
            quantity: -quantity,
            user_id: userId,
            note: note ? `Revisión: ${note}`.slice(0, 255) : 'Sellos quitados tras revisar una alerta',
        });
        return { cardId, removed: quantity, currentStamps: remaining, stampsRequired: program.stamps_required };
    });
}

// ── Canje del premio (FID-23) ─────────────────────────────────────────

const formatDay = (date) => formatShortDate(date).slice(0, 5); // 04/12

/**
 * Canjea el premio: la tarjeta vuelve a 0 y empieza otra vuelta. `expectedCycle`
 * es la vuelta que vio el panel: si ya cambió, alguien lo canjeó antes (doble clic,
 * dos cajas a la vez) y no se canjea dos veces.
 */
export function redeemReward(merchantId, cardId, expectedCycle, actor, { origin = null, idempotencyKey = null } = {}) {
    const userId = actor.id;
    return knex.transaction(async (trx) => {
        const card = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .forUpdate()
            .first('id', 'program_id', 'current_stamps', 'status', 'completed_at', 'reward_expires_at', 'cycle', 'rewards_redeemed');
        if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

        // FID-25: el mismo canje otra vez devuelve el resultado del primero.
        const repeated = await findByIdempotencyKey(merchantId, idempotencyKey, trx);
        if (repeated) {
            if (repeated.card_id !== cardId || repeated.type !== TRANSACTION_TYPES.REDEMPTION) throw IDEMPOTENCY_CONFLICT();
            const program = await scoped('loyalty_programs', merchantId, trx).where({ id: card.program_id }).first('stamps_required', 'reward_description');
            return {
                transactionId: repeated.id,
                undoableUntil: new Date(new Date(repeated.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
                cardId,
                currentStamps: card.current_stamps,
                stampsRequired: program.stamps_required,
                rewardsRedeemed: card.rewards_redeemed,
                rewardDescription: program.reward_description,
                replayed: true,
            };
        }
        if (card.status !== CARD_STATUS.ACTIVE) throw new AppError('La tarjeta está bloqueada', 409, 'CARD_BLOCKED');

        const program = await scoped('loyalty_programs', merchantId, trx)
            .where({ id: card.program_id })
            .first('stamps_required', 'reward_description');

        const alreadyRedeemed = () => new AppError('Este premio ya se canjeó', 409, 'ALREADY_REDEEMED');
        if (Number.isInteger(expectedCycle) && card.cycle !== expectedCycle) throw alreadyRedeemed();
        if (card.current_stamps < program.stamps_required) {
            if (Number.isInteger(expectedCycle)) throw alreadyRedeemed();
            throw new AppError('Esta tarjeta todavía no completa sus sellos', 409, 'REWARD_NOT_READY');
        }
        if (card.reward_expires_at && new Date(card.reward_expires_at) <= new Date()) {
            throw new AppError(`El premio venció el ${formatDay(card.reward_expires_at)}`, 409, 'REWARD_EXPIRED');
        }

        const flag = await ownCardFlag(merchantId, cardId, actor, 'canjear', trx);

        const remaining = card.current_stamps - program.stamps_required;
        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({
                current_stamps: remaining,
                completed_at: null,
                reward_expires_at: null,
                cycle: card.cycle + 1,
                rewards_redeemed: card.rewards_redeemed + 1,
                updated_at: trx.fn.now(),
            });

        const [transaction] = await trx('card_transactions')
            .insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.REDEMPTION,
                quantity: program.stamps_required,
                user_id: userId,
                origin,
                idempotency_key: idempotencyKey,
                flag,
                note: program.reward_description,
                // Para deshacer el canje tal cual (FID-23).
                metadata: JSON.stringify({
                    previous: { completedAt: card.completed_at, rewardExpiresAt: card.reward_expires_at, cycle: card.cycle },
                }),
            })
            .returning(['id', 'created_at']);

        return {
            transactionId: transaction.id,
            undoableUntil: new Date(new Date(transaction.created_at).getTime() + UNDO_WINDOW_MINUTES * 60_000),
            cardId,
            currentStamps: remaining,
            stampsRequired: program.stamps_required,
            rewardsRedeemed: card.rewards_redeemed + 1,
            rewardDescription: program.reward_description,
        };
    });
}

/** Deshace un canje (5 minutos, quien canjeó o el dueño, una vez): la tarjeta queda como antes. */
export function undoRedemption(merchantId, cardId, transactionId, user, { isOwner }) {
    return knex
        .transaction(async (trx) => {
            const card = await scoped('cards', merchantId, trx)
                .where({ id: cardId })
                .forUpdate()
                .first('id', 'program_id', 'current_stamps', 'rewards_redeemed');
            if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

            const redemption = await scoped('card_transactions', merchantId, trx)
                .where({ id: transactionId, card_id: cardId, type: TRANSACTION_TYPES.REDEMPTION })
                .first(
                    'id',
                    'quantity',
                    'user_id',
                    'created_at',
                    'metadata',
                    trx.raw(`created_at > now() - interval '${UNDO_WINDOW_MINUTES} minutes' AS undoable`)
                );
            if (!redemption) throw new AppError('No encontramos ese canje', 404, 'NOT_FOUND');

            const undone = await scoped('card_transactions', merchantId, trx).where({ reverses_transaction_id: redemption.id }).first('id');
            if (undone) throw new AppError('Este canje ya se deshizo', 409, 'ALREADY_UNDONE');
            if (!redemption.undoable) {
                throw new AppError(`Ya pasaron más de ${UNDO_WINDOW_MINUTES} minutos: este canje no se puede deshacer`, 409, 'UNDO_EXPIRED');
            }
            if (!isOwner && redemption.user_id !== user.id) {
                throw new AppError('Solo quien entregó el premio o el dueño pueden deshacerlo', 403, 'NOT_ALLOWED');
            }

            // Movimientos posteriores que siguen vigentes: no cuentan los ya deshechos
            // ni los propios "deshacer".
            const later = await scoped('card_transactions as t', merchantId, trx)
                .where('t.card_id', cardId)
                .where('t.created_at', '>', redemption.created_at)
                .whereNot('t.id', redemption.id)
                .whereNull('t.reverses_transaction_id')
                .whereNotExists(function reversed() {
                    this.select(trx.raw('1')).from('card_transactions as r').whereRaw('r.reverses_transaction_id = t.id');
                })
                .first('t.id');
            if (later) {
                throw new AppError('Primero deshaz el sello que diste después del canje', 409, 'LATER_MOVEMENTS');
            }

            const previous = redemption.metadata?.previous ?? {};
            await scoped('cards', merchantId, trx)
                .where({ id: cardId })
                .update({
                    current_stamps: card.current_stamps + redemption.quantity,
                    completed_at: previous.completedAt ?? trx.fn.now(),
                    reward_expires_at: previous.rewardExpiresAt ?? null,
                    cycle: previous.cycle ?? trx.raw('cycle - 1'),
                    rewards_redeemed: Math.max(0, card.rewards_redeemed - 1),
                    updated_at: trx.fn.now(),
                });

            await trx('card_transactions').insert({
                merchant_id: merchantId,
                card_id: cardId,
                type: TRANSACTION_TYPES.ADJUSTMENT,
                quantity: redemption.quantity,
                user_id: user.id,
                note: 'Deshacer canje',
                reverses_transaction_id: redemption.id,
            });

            return { cardId, currentStamps: card.current_stamps + redemption.quantity };
        })
        .catch((err) => {
            if (err.code === '23505') throw new AppError('Este canje ya se deshizo', 409, 'ALREADY_UNDONE');
            throw err;
        });
}
