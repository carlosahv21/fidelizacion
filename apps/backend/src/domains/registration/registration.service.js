// Enlace de registro, QR y afiche (FID-17).
import crypto from 'crypto';
import QRCode from 'qrcode';
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { CONSENT_VERSION, MERCHANT_STATUS, NOTIFICATION_KINDS } from '@rebono/shared';
import { localDay, notify } from '#domains/notifications/notifications.service.js';
import { findMerchantProfile, slugify } from '#domains/merchants/merchants.repository.js';
import { findActiveProgram, findProgram } from '#domains/programs/programs.repository.js';
import { publicUrl } from '#services/storage/fileStorage.js';
import { anonymizeCustomer } from '#domains/customers/customers.repository.js';
import { buildPosterPdf } from '#services/poster/posterService.js';
import {
    codeExists,
    countRecentQrSignups,
    findActiveLink,
    findCustomerByPhone,
    findLinkByCodePublic,
    insertLink,
    insertQrCustomerWithCard,
    revokeActiveLink,
} from './registrationLinks.repository.js';

/** Tope de registros por QR de un comercio en una hora (además del límite por IP). */
const QR_SIGNUPS_PER_HOUR = 60;

const PUBLIC_WEB_URL = () => (process.env.PUBLIC_WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');

export const registrationUrl = (code) => `${PUBLIC_WEB_URL()}/r/${code}`;

// Sin 0/o, 1/l/i: el sufijo se puede dictar o copiar a mano sin confusiones.
const SUFFIX_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function randomSuffix(length = 4) {
    const bytes = crypto.randomBytes(length);
    return Array.from(bytes, (b) => SUFFIX_ALPHABET[b % SUFFIX_ALPHABET.length]).join('');
}

/**
 * Código libre a partir del nombre ACTUAL del comercio: el nombre solo si nadie
 * lo usó nunca (ni revocado); si no, nombre-xxxx.
 */
async function freeCode(slug, trx) {
    if (!(await codeExists(slug, trx))) return slug;
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const candidate = `${slug}-${randomSuffix()}`;
        if (!(await codeExists(candidate, trx))) return candidate;
    }
    throw new AppError('No se pudo generar un enlace nuevo, intenta de nuevo', 500);
}

const toLinkPayload = (link) => ({
    code: link.code,
    url: registrationUrl(link.code),
    createdAt: link.created_at,
});

/** Enlace activo del programa; lo crea si aún no tiene (p. ej. un programa nuevo). */
export async function ensureRegistrationLink(merchantId, programId, trx = knex) {
    const existing = await findActiveLink(merchantId, programId, trx);
    if (existing) return existing;

    const merchant = await findMerchantProfile(merchantId);
    const code = await freeCode(slugify(merchant.name), trx);
    return insertLink(merchantId, programId, code, trx);
}

async function requireProgram(merchantId, programId) {
    const program = await findProgram(merchantId, programId);
    if (!program) throw new AppError('Programa no encontrado', 404, 'NOT_FOUND');
    return program;
}

export async function getRegistrationLink(merchantId, programId) {
    await requireProgram(merchantId, programId);
    return toLinkPayload(await ensureRegistrationLink(merchantId, programId));
}

/** Revoca el enlace activo y crea uno nuevo con el nombre actual. Los QR impresos dejan de servir. */
export async function regenerateRegistrationLink(merchantId, programId) {
    await requireProgram(merchantId, programId);
    const merchant = await findMerchantProfile(merchantId);

    const link = await knex.transaction(async (trx) => {
        await revokeActiveLink(merchantId, programId, trx);
        const code = await freeCode(slugify(merchant.name), trx);
        return insertLink(merchantId, programId, code, trx);
    });
    return toLinkPayload(link);
}

// Navy sobre blanco: buen contraste para cualquier lector de QR.
const QR_OPTIONS = { errorCorrectionLevel: 'M', margin: 2, color: { dark: '#16173DFF', light: '#FFFFFFFF' } };

export function buildQrPng(url, width = 1024) {
    return QRCode.toBuffer(url, { ...QR_OPTIONS, type: 'png', width });
}

export async function getQrDownload(merchantId, programId) {
    const link = await ensureRegistrationLink(merchantId, (await requireProgram(merchantId, programId)).id);
    const merchant = await findMerchantProfile(merchantId);
    return { png: await buildQrPng(registrationUrl(link.code)), filename: `qr-${merchant.slug}.png` };
}

export async function getPosterDownload(merchantId, programId) {
    const program = await requireProgram(merchantId, programId);
    const merchant = await findMerchantProfile(merchantId);
    const link = await ensureRegistrationLink(merchantId, program.id);
    const url = registrationUrl(link.code);

    const pdf = await buildPosterPdf({ merchant, program, url, qrPng: await buildQrPng(url, 900) });
    return { pdf, filename: `afiche-${merchant.slug}.pdf` };
}

/** Para crear el programa (FID-14) con su enlace listo. */
export async function ensureLinkForActiveProgram(merchantId) {
    const program = await findActiveProgram(merchantId);
    if (program) await ensureRegistrationLink(merchantId, program.id);
}

/**
 * Página pública /r/<code>. 404 si no existe; 410 si fue revocado o el comercio
 * o el programa ya no están activos. Solo datos de vitrina.
 */
/** Enlace activo por código, o 404 / 410. */
async function requireActiveLink(code) {
    const row = /^[a-z0-9-]{1,80}$/.test(code) ? await findLinkByCodePublic(code) : null;
    if (!row) throw new AppError('Este enlace no existe', 404, 'NOT_FOUND');

    if (!row.active || !row.program_active || row.merchant_status !== MERCHANT_STATUS.ACTIVE) {
        throw new AppError('Este enlace ya no está activo', 410, 'LINK_INACTIVE');
    }
    return row;
}

export async function getPublicRegistration(code) {
    const row = await requireActiveLink(code);

    return {
        code: row.code,
        merchant: {
            name: row.merchant_name,
            logoUrl: publicUrl(row.merchant_logo_path),
            brandColor: row.merchant_brand_color,
            phone: row.merchant_phone,
            city: row.merchant_city,
        },
        program: {
            name: row.program_name,
            stampsRequired: row.stamps_required,
            rewardDescription: row.reward_description,
            template: row.template,
            backgroundColor: row.background_color,
            stampIcon: row.stamp_icon,
            stampMode: row.stamp_mode,
            maxStampsPerDay: row.max_stamps_per_day,
            rewardExpiryDays: row.reward_expiry_days,
            conditions: row.conditions,
        },
    };
}

const ALREADY_REGISTERED = () =>
    new AppError('Ya tienes tarjeta aquí. Pide en caja que te la reenvíen.', 409, 'ALREADY_REGISTERED');

/**
 * Registro del cliente desde /r/<code> (FID-18): crea el cliente y su tarjeta.
 * Si el celular ya está registrado en el comercio NO entrega la tarjeta (no
 * verificamos el número; ver FID-43): se la reenvían en caja.
 * @returns {{ firstName: string, cardId: string, merchantId: string }}
 */
export async function registerCustomer(code, data) {
    const link = await requireActiveLink(code);

    const created = await knex
        .transaction(async (trx) => {
            if ((await countRecentQrSignups(link.merchant_id, trx)) >= QR_SIGNUPS_PER_HOUR) {
                throw new AppError(
                    'Este comercio recibió muchos registros en la última hora. Intenta de nuevo más tarde.',
                    429,
                    'TOO_MANY_SIGNUPS'
                );
            }
            const existing = await findCustomerByPhone(link.merchant_id, data.phone, trx);
            if (existing && !existing.deleted_at) throw ALREADY_REGISTERED();
            // FID-28: si estaba en la papelera, el registro viejo se borra definitivamente
            // y empieza de cero con su nueva autorización.
            if (existing) await anonymizeCustomer(link.merchant_id, existing.id, trx);

            return insertQrCustomerWithCard(link.merchant_id, link.program_id, { ...data, consentVersion: CONSENT_VERSION }, trx);
        })
        .catch((err) => {
            // Doble envío del formulario: lo frena unique(merchant_id, phone).
            if (err.code === '23505') throw ALREADY_REGISTERED();
            throw err;
        });

    // FID-48: "N clientes nuevos hoy" en la campana del dueño (una por día).
    await notify({
        merchantId: link.merchant_id,
        kind: NOTIFICATION_KINDS.NEW_CUSTOMERS,
        dedupeKey: `new-customers:${localDay()}`,
        title: (n) => (n === 1 ? '1 cliente nuevo hoy por el QR' : `${n} clientes nuevos hoy por el QR`),
        body: 'Se registraron solos escaneando tu QR.',
        link: '/panel/clientes',
        mode: 'increment',
    });

    return { firstName: created.customerName.split(' ')[0], cardId: created.cardId, merchantId: link.merchant_id };
}
