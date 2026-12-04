// Emisión y actualización de tarjetas de sellos en Google Wallet (FID-9).
//
//   Programa de fidelización → LoyaltyClass  "<issuerId>.<program_id>"
//   Tarjeta del cliente      → LoyaltyObject "<issuerId>.<card_id>"
//
// Ambos se crean una sola vez: si Google responde 409 (ya existe) se reutilizan.
import AppError from '#shared/utils/AppError.js';
import { getGoogleWalletConfig } from '#config/googleWallet.js';
import { walletRequest, buildSaveUrl, GoogleWalletApiError } from './googleWallet.client.js';
import { findCardForWallet, setCardGoogleObjectId } from '#domains/cards/cards.repository.js';
import {
    findProgram,
    listProgramWalletCards,
    listProgramsWithGoogleClass,
    setProgramGoogleClassId,
} from '#domains/programs/programs.repository.js';
import { publicBannerUrl } from '#services/banner/bannerService.js';
import { findMerchantProfile } from '#domains/merchants/merchants.repository.js';
import { isPubliclyReachable, publicUrl } from '#services/storage/fileStorage.js';
import { describeProgramRules, formatShortDate } from '@rebono/shared';

const classIdFor = (issuerId, programId) => `${issuerId}.${programId}`;
const objectIdFor = (issuerId, cardId) => `${issuerId}.${cardId}`;

/** Código corto legible que acompaña al QR (primeros 8 caracteres del id). */
const shortCode = (cardId) => cardId.slice(0, 8).toUpperCase();

// Google no deja personalizar el texto de la notificación push, así que el
// frente del pase dice "¡Premio listo!" cuando la tarjeta está completa (FID-15).
const stampsBalance = (current, required) => ({
    label: 'Sellos',
    balance: { string: current >= required ? '¡Premio listo!' : `${current} de ${required}` },
});

/**
 * Logo de la plantilla (FID-12): el del programa; si no hay, el del comercio
 * (solo si Google puede descargarlo: https pública); si no, el de Rebono.
 */
function resolveLogoUrl(programLogoUrl, merchantLogoPath, defaultLogoUrl) {
    if (programLogoUrl) return programLogoUrl;
    const merchantLogo = publicUrl(merchantLogoPath);
    if (merchantLogo && isPubliclyReachable(merchantLogo)) return merchantLogo;
    return defaultLogoUrl;
}

/** heroImage con los sellos dibujados (FID-14); solo si Google puede descargarlo. */
function heroImage(programId, filled, designVersion) {
    const uri = publicBannerUrl(programId, filled, designVersion);
    return uri
        ? { heroImage: { sourceUri: { uri }, contentDescription: { defaultValue: { language: 'es', value: `${filled} sellos` } } } }
        : {};
}

/** "Condiciones" de la plantilla (FID-15): reglas del programa + texto del dueño. */
function classTextModules(program) {
    const body = describeProgramRules({
        stampMode: program.stamp_mode,
        maxStampsPerDay: program.max_stamps_per_day,
        rewardExpiryDays: program.reward_expiry_days,
        conditions: program.conditions,
    }).join('\n');
    return [{ id: 'conditions', header: 'Condiciones', body }];
}

/** Premio de la tarjeta y, si ya lo ganó y vence, hasta cuándo puede reclamarlo. */
function objectTextModules(rewardDescription, rewardExpiresAt) {
    const modules = [{ id: 'reward', header: 'Premio', body: rewardDescription }];
    if (rewardExpiresAt) {
        modules.push({ id: 'reward_expiry', header: 'Premio disponible hasta', body: formatShortDate(rewardExpiresAt) });
    }
    return modules;
}

const programLogo = (uri, merchantName) => ({
    sourceUri: { uri },
    contentDescription: { defaultValue: { language: 'es', value: `Logo de ${merchantName}` } },
});

function buildLoyaltyClass(card, { issuerId, defaultLogoUrl }) {
    return {
        id: classIdFor(issuerId, card.program_id),
        issuerName: card.merchant_name,
        programName: card.program_name,
        programLogo: programLogo(
            resolveLogoUrl(card.logo_url, card.merchant_logo_path, defaultLogoUrl),
            card.merchant_name
        ),
        hexBackgroundColor: card.background_color,
        ...heroImage(card.program_id, 0, card.design_version),
        textModulesData: classTextModules(card),
        countryCode: 'CO',
        reviewStatus: 'UNDER_REVIEW',
    };
}

function buildLoyaltyObject(card, classId, { issuerId }) {
    return {
        id: objectIdFor(issuerId, card.id),
        classId,
        state: 'ACTIVE',
        accountName: card.customer_name,
        accountId: shortCode(card.id),
        loyaltyPoints: stampsBalance(card.current_stamps, card.stamps_required),
        ...heroImage(card.program_id, card.current_stamps, card.design_version),
        textModulesData: objectTextModules(card.reward_description, card.reward_expires_at),
        barcode: {
            type: 'QR_CODE',
            value: card.id,
            alternateText: shortCode(card.id),
        },
    };
}

function toAppError(err, action) {
    if (err instanceof GoogleWalletApiError) {
        console.error(`[GoogleWallet] ${action} falló (HTTP ${err.status}): ${err.message}`);
        return new AppError('No se pudo comunicar con Google Wallet', 502, 'GOOGLE_WALLET_ERROR');
    }
    return err;
}

async function ensureLoyaltyClass(merchantId, card, config) {
    const body = buildLoyaltyClass(card, config);

    if (card.google_wallet_class_id !== body.id) {
        try {
            await walletRequest('POST', '/loyaltyClass', body);
        } catch (err) {
            if (!(err instanceof GoogleWalletApiError && err.status === 409)) throw err;
        }
        await setProgramGoogleClassId(merchantId, card.program_id, body.id);
    }

    return body.id;
}

async function ensureLoyaltyObject(merchantId, card, classId, config) {
    const body = buildLoyaltyObject(card, classId, config);

    try {
        await walletRequest('POST', '/loyaltyObject', body);
    } catch (err) {
        if (!(err instanceof GoogleWalletApiError && err.status === 409)) throw err;
        // Ya existía: lo dejamos al día con los sellos actuales.
        await walletRequest('PATCH', `/loyaltyObject/${encodeURIComponent(body.id)}`, {
            loyaltyPoints: body.loyaltyPoints,
            textModulesData: body.textModulesData,
            ...(body.heroImage ? { heroImage: body.heroImage } : {}),
        });
    }

    if (card.google_wallet_object_id !== body.id) {
        await setCardGoogleObjectId(merchantId, card.id, body.id);
    }

    return body.id;
}

/**
 * Asegura la plantilla y la tarjeta en Google y devuelve el enlace de guardado.
 * Lanza 404 si la tarjeta no es del comercio.
 */
export async function getGoogleSaveUrl(merchantId, cardId) {
    const card = await findCardForWallet(merchantId, cardId);
    if (!card) throw new AppError('Tarjeta no encontrada', 404, 'NOT_FOUND');

    const config = getGoogleWalletConfig();

    try {
        const classId = await ensureLoyaltyClass(merchantId, card, config);
        const objectId = await ensureLoyaltyObject(merchantId, card, classId, config);
        return buildSaveUrl(objectId);
    } catch (err) {
        throw toAppError(err, 'Emitir la tarjeta');
    }
}

/**
 * Deja la tarjeta de Google igual que en la base: sellos, banner y el premio con
 * su fecha límite (FID-15). Nunca lanza: el cambio ya quedó guardado en la base.
 * @returns {Promise<'ok'|'failed'|'skipped'>}
 */
export async function syncCardToWallet(merchantId, cardId) {
    try {
        const card = await findCardForWallet(merchantId, cardId);
        if (!card?.google_wallet_object_id) return 'skipped';

        await walletRequest('PATCH', `/loyaltyObject/${encodeURIComponent(card.google_wallet_object_id)}`, {
            accountName: card.customer_name,
            loyaltyPoints: stampsBalance(card.current_stamps, card.stamps_required),
            ...heroImage(card.program_id, card.current_stamps, card.design_version),
            textModulesData: objectTextModules(card.reward_description, card.reward_expires_at),
        });
        return 'ok';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Actualizar la tarjeta falló (${detail})`);
        return 'failed';
    }
}

/**
 * Activa o desactiva el pase del cliente (FID-28: papelera). INACTIVE lo deja
 * en el Wallet como "vencido" y sin uso; ACTIVE lo devuelve. Nunca lanza.
 * @param {'ACTIVE'|'INACTIVE'} state
 * @param {object} [extra] campos adicionales, p. ej. { accountName } al anonimizar
 * @returns {Promise<'ok'|'failed'>}
 */
export async function setCustomerWalletState(googleObjectId, state, extra = {}) {
    try {
        await walletRequest('PATCH', `/loyaltyObject/${encodeURIComponent(googleObjectId)}`, { state, ...extra });
        return 'ok';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Cambiar el estado del pase a ${state} falló (${detail})`);
        return 'failed';
    }
}

/**
 * Lleva el nombre (y el logo, si ya es público) del comercio a las plantillas
 * que ya existen en Google Wallet (FID-12). Nunca lanza: el perfil ya se guardó.
 * @returns {Promise<'ok'|'failed'|'skipped'>}
 */
export async function syncMerchantClasses(merchantId) {
    try {
        const programs = await listProgramsWithGoogleClass(merchantId);
        if (programs.length === 0) return 'skipped';

        const merchant = await findMerchantProfile(merchantId);
        const { defaultLogoUrl } = getGoogleWalletConfig();

        for (const program of programs) {
            await walletRequest('PATCH', `/loyaltyClass/${encodeURIComponent(program.google_wallet_class_id)}`, {
                issuerName: merchant.name,
                programLogo: programLogo(
                    resolveLogoUrl(program.logo_url, merchant.logo_path, defaultLogoUrl),
                    merchant.name
                ),
                reviewStatus: 'UNDER_REVIEW',
            });
        }
        return 'ok';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Actualizar plantillas del comercio falló (${detail})`);
        return 'failed';
    }
}

/**
 * Tras editar el programa (FID-14): actualiza la plantilla en Google y todas las
 * tarjetas ya emitidas (nombre, color, banner, "x de N", premio y condiciones). Nunca lanza.
 * @returns {Promise<'ok'|'failed'|'skipped'>}
 */
export async function syncProgramToWallet(merchantId, programId) {
    try {
        const program = await findProgram(merchantId, programId);
        if (!program?.google_wallet_class_id) return 'skipped';

        const merchant = await findMerchantProfile(merchantId);
        const { defaultLogoUrl } = getGoogleWalletConfig();

        await walletRequest('PATCH', `/loyaltyClass/${encodeURIComponent(program.google_wallet_class_id)}`, {
            issuerName: merchant.name,
            programName: program.name,
            hexBackgroundColor: program.background_color,
            programLogo: programLogo(resolveLogoUrl(program.logo_url, merchant.logo_path, defaultLogoUrl), merchant.name),
            ...heroImage(program.id, 0, program.design_version),
            textModulesData: classTextModules(program),
            reviewStatus: 'UNDER_REVIEW',
        });

        const cards = await listProgramWalletCards(merchantId, programId);
        let failures = 0;
        for (const card of cards) {
            const current = Math.min(card.current_stamps, program.stamps_required);
            try {
                await walletRequest('PATCH', `/loyaltyObject/${encodeURIComponent(card.google_wallet_object_id)}`, {
                    loyaltyPoints: stampsBalance(current, program.stamps_required),
                    ...heroImage(program.id, current, program.design_version),
                    textModulesData: objectTextModules(program.reward_description, card.reward_expires_at),
                });
            } catch (err) {
                failures += 1;
                const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
                console.error(`[GoogleWallet] Actualizar una tarjeta del programa falló (${detail})`);
            }
        }
        return failures === 0 ? 'ok' : 'failed';
    } catch (err) {
        const detail = err instanceof GoogleWalletApiError ? `HTTP ${err.status}: ${err.message}` : err.message;
        console.error(`[GoogleWallet] Actualizar el programa falló (${detail})`);
        return 'failed';
    }
}
