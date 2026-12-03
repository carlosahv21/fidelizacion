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
import { setProgramGoogleClassId } from '#domains/programs/programs.repository.js';

const classIdFor = (issuerId, programId) => `${issuerId}.${programId}`;
const objectIdFor = (issuerId, cardId) => `${issuerId}.${cardId}`;

/** Código corto legible que acompaña al QR (primeros 8 caracteres del id). */
const shortCode = (cardId) => cardId.slice(0, 8).toUpperCase();

const stampsBalance = (current, required) => ({
    label: 'Sellos',
    balance: { string: `${current} de ${required}` },
});

function buildLoyaltyClass(card, { issuerId, defaultLogoUrl }) {
    return {
        id: classIdFor(issuerId, card.program_id),
        issuerName: card.merchant_name,
        programName: card.program_name,
        programLogo: {
            sourceUri: { uri: card.logo_url || defaultLogoUrl },
            contentDescription: {
                defaultValue: { language: 'es', value: `Logo de ${card.merchant_name}` },
            },
        },
        hexBackgroundColor: card.background_color,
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
        textModulesData: [
            { id: 'reward', header: 'Premio', body: card.reward_description },
        ],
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
 * Lleva el saldo de sellos de la tarjeta a Google. Nunca lanza: el sello ya
 * quedó guardado en la base, así que solo informa el resultado.
 * @returns {'ok'|'failed'|'skipped'}
 */
export async function syncCardStamps({ googleObjectId, currentStamps, stampsRequired }) {
    if (!googleObjectId) return 'skipped';

    try {
        await walletRequest('PATCH', `/loyaltyObject/${encodeURIComponent(googleObjectId)}`, {
            loyaltyPoints: stampsBalance(currentStamps, stampsRequired),
        });
        return 'ok';
    } catch (err) {
        if (err instanceof GoogleWalletApiError) {
            console.error(`[GoogleWallet] Actualizar sellos falló (HTTP ${err.status}): ${err.message}`);
        } else {
            console.error(`[GoogleWallet] Actualizar sellos falló: ${err.message}`);
        }
        return 'failed';
    }
}
