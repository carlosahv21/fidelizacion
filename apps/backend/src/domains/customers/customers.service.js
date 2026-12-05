// Gestión de clientes desde el panel y papelera (FID-28).
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { CONSENT_VERSION, TRASH_RETENTION_DAYS } from '@rebono/shared';
import { findActiveProgram } from '#domains/programs/programs.repository.js';
import { syncCardToWallet } from '#services/googleWallet/googleWallet.service.js';
import { toWalletSync } from '#domains/cards/cards.repository.js';
import {
    anonymizeCustomer,
    findCustomerByPhone,
    findCustomerWithCard,
    insertCard,
    insertPanelCustomer,
    listCustomerWalletCards,
    listTrashPage,
    moveCustomerToTrash,
    restoreCustomer,
    updateCustomer,
} from './customers.repository.js';

const NOT_FOUND = () => new AppError('Cliente no encontrado', 404, 'NOT_FOUND');

/** Fila de cliente + tarjeta → lo que ve el panel. */
export const toCustomerPayload = (row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    birthDate: row.birth_date,
    source: row.source,
    createdAt: row.created_at,
    // FID-30: pidió no recibir recordatorios.
    noReminders: Boolean(row.no_reminders),
    card: row.card_id
        ? {
              id: row.card_id,
              currentStamps: row.current_stamps,
              stampsRequired: row.stamps_required,
              status: row.card_status,
              rewardExpiresAt: row.reward_expires_at,
              lastStampAt: row.last_stamp_at,
              rewardsRedeemed: row.rewards_redeemed,
              // FID-26: la migración del cartón solo va en la primera vuelta y una vez.
              cycle: row.cycle,
              hasMigration: Boolean(row.has_migration),
              walletLinkCreated: Boolean(row.google_wallet_object_id),
              // FID-20: al día / pendiente / con error (null si no está en Wallet).
              walletSync: toWalletSync(row),
              // FID-29 / FID-30
              inactive: Boolean(row.is_inactive),
              lastReminderAt: row.last_reminder_at ?? null,
          }
        : null,
});

/** Error si el celular ya es de otro cliente (en la lista o en la papelera). */
async function assertPhoneFree(merchantId, phone, exceptId, trx) {
    const owner = await findCustomerByPhone(merchantId, phone, trx);
    if (!owner || owner.id === exceptId) return;
    if (owner.deleted_at) {
        const err = new AppError('Este celular es de un cliente que está en la papelera', 409, 'PHONE_IN_TRASH');
        err.data = { customerId: owner.id };
        throw err;
    }
    throw new AppError('Ya hay un cliente con este celular', 409, 'PHONE_TAKEN');
}

const PHONE_TAKEN = () => new AppError('Ya hay un cliente con este celular', 409, 'PHONE_TAKEN');

/** Alta desde el panel con la constancia de autorización y su tarjeta. */
export async function createCustomer(merchantId, userId, data) {
    const id = await knex
        .transaction(async (trx) => {
            const program = await findActiveProgram(merchantId);
            if (!program) {
                throw new AppError('Primero crea tu programa de fidelización en Programas', 409, 'NO_ACTIVE_PROGRAM');
            }
            await assertPhoneFree(merchantId, data.phone, null, trx);

            const customerId = await insertPanelCustomer(merchantId, { ...data, consentVersion: CONSENT_VERSION }, userId, trx);
            await insertCard(merchantId, customerId, program.id, trx);
            return customerId;
        })
        .catch((err) => {
            if (err.code === '23505') throw PHONE_TAKEN();
            throw err;
        });

    return toCustomerPayload(await findCustomerWithCard(merchantId, id));
}

export async function editCustomer(merchantId, id, data) {
    await knex
        .transaction(async (trx) => {
            await assertPhoneFree(merchantId, data.phone, id, trx);
            if (!(await updateCustomer(merchantId, id, data, trx))) throw NOT_FOUND();
        })
        .catch((err) => {
            if (err.code === '23505') throw PHONE_TAKEN();
            throw err;
        });

    // El nombre también va impreso en el pase de Google Wallet.
    const row = await findCustomerWithCard(merchantId, id);
    const walletSync = row.card_id && row.google_wallet_object_id ? await syncCardToWallet(merchantId, row.card_id) : 'skipped';
    return { customer: toCustomerPayload(row), walletSync };
}

/** Pone el pase de cada tarjeta del cliente en ACTIVE o INACTIVE. Nunca lanza. */
/**
 * Lleva a Google el estado de los pases del cliente. El estado sale de la base
 * (tarjeta bloqueada en la papelera = INACTIVE; nombre anonimizado al borrar), así
 * que si falla, el reintento automático lo deja bien (FID-20).
 */
async function setWalletState(merchantId, customerId) {
    const cards = await listCustomerWalletCards(merchantId, customerId);
    if (cards.length === 0) return 'skipped';
    const results = await Promise.all(cards.map((c) => syncCardToWallet(merchantId, c.id)));
    return results.every((r) => r === 'ok') ? 'ok' : 'failed';
}

export async function trashCustomer(merchantId, id, userId) {
    if (!(await moveCustomerToTrash(merchantId, id, userId))) throw NOT_FOUND();
    return { walletSync: await setWalletState(merchantId, id) };
}

export async function restoreFromTrash(merchantId, id) {
    if (!(await restoreCustomer(merchantId, id))) {
        throw new AppError('Este cliente ya no está en la papelera', 404, 'NOT_FOUND');
    }
    const walletSync = await setWalletState(merchantId, id);
    return { customer: toCustomerPayload(await findCustomerWithCard(merchantId, id)), walletSync };
}

/**
 * Borrado definitivo: anonimiza y quita el nombre impreso en el pase de Wallet.
 * Lo usan el dueño (purgeCustomer) y el proceso horario de la papelera.
 * @returns {Promise<{ purged: boolean, walletSync?: string }>}
 */
export async function anonymizeAndClearWallet(merchantId, id) {
    if (!(await anonymizeCustomer(merchantId, id))) return { purged: false };
    const walletSync = await setWalletState(merchantId, id);
    return { purged: true, walletSync };
}

export async function purgeCustomer(merchantId, id) {
    const { purged, walletSync } = await anonymizeAndClearWallet(merchantId, id);
    if (!purged) throw new AppError('Este cliente ya no está en la papelera', 404, 'NOT_FOUND');
    return { walletSync };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function getTrash(merchantId, params) {
    const { rows, total } = await listTrashPage(merchantId, params);
    const items = rows.map((row) => ({
        id: row.id,
        name: row.name,
        phone: row.phone,
        source: row.source,
        createdAt: row.created_at,
        deletedAt: row.deleted_at,
        deletedBy: row.deleted_by_name,
        purgeAt: new Date(new Date(row.deleted_at).getTime() + TRASH_RETENTION_DAYS * DAY_MS),
        currentStamps: row.current_stamps,
        stampsRequired: row.stamps_required,
    }));
    return { items, total, page: params.page, pageSize: params.pageSize };
}
