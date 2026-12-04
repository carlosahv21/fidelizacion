import knex from '#config/knex.js';
import { scoped } from '#shared/db/scoped.js';
import AppError from '#shared/utils/AppError.js';
import { CARD_STATUS, TRANSACTION_TYPES } from '@rebono/shared';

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
            'p.design_version'
        )
        .where('c.id', id)
        .first();
}

export function setCardGoogleObjectId(merchantId, cardId, objectId) {
    return scoped('cards', merchantId)
        .where({ id: cardId })
        .update({ google_wallet_object_id: objectId, updated_at: knex.fn.now() });
}

/**
 * Suma sellos a una tarjeta y registra el movimiento, en una transacción.
 * La fila de la tarjeta se bloquea (FOR UPDATE) para que dos sellos
 * simultáneos no pisen el conteo. Nunca pasa del total del programa: si se
 * piden más de los que faltan, suma solo los que faltan.
 *
 * Errores: 404 si la tarjeta no es del comercio, 409 si está bloqueada o completa.
 * @param {string|null} userId - Quién selló. null mientras no hay login (FID-11).
 */
export function addStamps(merchantId, cardId, quantity, userId = null) {
    return knex.transaction(async (trx) => {
        const card = await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .forUpdate()
            .first('id', 'program_id', 'current_stamps', 'status', 'google_wallet_object_id');

        if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

        if (card.status !== CARD_STATUS.ACTIVE) {
            throw new AppError('La tarjeta está bloqueada', 409, 'CARD_BLOCKED');
        }

        const program = await scoped('loyalty_programs', merchantId, trx)
            .where({ id: card.program_id })
            .first('stamps_required', 'design_version');

        const missing = program.stamps_required - card.current_stamps;
        if (missing <= 0) {
            throw new AppError('La tarjeta ya está completa: falta redimir el premio', 409, 'CARD_FULL');
        }

        const added = Math.min(quantity, missing);
        const currentStamps = card.current_stamps + added;

        await scoped('cards', merchantId, trx)
            .where({ id: cardId })
            .update({ current_stamps: currentStamps, updated_at: knex.fn.now() });

        await trx('card_transactions').insert({
            merchant_id: merchantId,
            card_id: cardId,
            type: TRANSACTION_TYPES.STAMP,
            quantity: added,
            user_id: userId,
        });

        return {
            cardId,
            added,
            currentStamps,
            stampsRequired: program.stamps_required,
            completed: currentStamps === program.stamps_required,
            googleObjectId: card.google_wallet_object_id,
            programId: card.program_id,
            designVersion: program.design_version,
        };
    });
}
