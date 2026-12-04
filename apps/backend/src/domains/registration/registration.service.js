// Enlace de registro, QR y afiche (FID-17).
import crypto from 'crypto';
import QRCode from 'qrcode';
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { MERCHANT_STATUS } from '@rebono/shared';
import { findMerchantProfile, slugify } from '#domains/merchants/merchants.repository.js';
import { findActiveProgram, findProgram } from '#domains/programs/programs.repository.js';
import { publicUrl } from '#services/storage/fileStorage.js';
import { buildPosterPdf } from '#services/poster/posterService.js';
import {
    codeExists,
    findActiveLink,
    findLinkByCodePublic,
    insertLink,
    revokeActiveLink,
} from './registrationLinks.repository.js';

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
export async function getPublicRegistration(code) {
    const row = /^[a-z0-9-]{1,80}$/.test(code) ? await findLinkByCodePublic(code) : null;
    if (!row) throw new AppError('Este enlace no existe', 404, 'NOT_FOUND');

    if (!row.active || !row.program_active || row.merchant_status !== MERCHANT_STATUS.ACTIVE) {
        throw new AppError('Este enlace ya no está activo', 410, 'LINK_INACTIVE');
    }

    return {
        code: row.code,
        merchant: {
            name: row.merchant_name,
            logoUrl: publicUrl(row.merchant_logo_path),
            brandColor: row.merchant_brand_color,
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
