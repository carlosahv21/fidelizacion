// Escáner de caja (FID-21): de lo que lee la cámara (o escribe el empleado) a la tarjeta.
import AppError from '#shared/utils/AppError.js';
import { CARD_STATUS, STAMP_MODES, cardShortCode, isUuid } from '@rebono/shared';
import { cardExistsInAnyMerchant, findCardForScan, findCardIdsByPrefix, stampsGivenToday } from './cards.repository.js';

const NOT_FOUND = () => new AppError('No encontramos esa tarjeta. Revisa el código o busca al cliente por su celular.', 404, 'CARD_NOT_FOUND');
const OTHER_MERCHANT = () => new AppError('Esta tarjeta no es de tu comercio', 403, 'CARD_OTHER_MERCHANT');

/**
 * Convierte lo leído en { id } (uuid completo del QR) o { prefix } (código corto
 * de 8 caracteres del pase). Acepta mayúsculas, espacios y guiones.
 */
export function parseScanCode(raw) {
    const text = String(raw ?? '').trim().toLowerCase();
    if (isUuid(text)) return { id: text };
    const compact = text.replace(/[\s-]/g, '');
    if (/^[0-9a-f]{8}$/.test(compact)) return { prefix: compact };
    throw new AppError('Ese código no es válido. Es el de 8 caracteres que aparece debajo del QR de la tarjeta.', 400, 'INVALID_CODE');
}

/** Estado de la tarjeta para la caja: qué se puede hacer con ella ahora. */
function scanState(row) {
    if (row.customer_deleted_at) return 'trash';
    if (row.status !== CARD_STATUS.ACTIVE) return 'blocked';
    if (!row.program_active) return 'old_program';
    if (row.current_stamps >= row.stamps_required) return 'reward_pending';
    return 'active';
}

export async function lookupCard(merchantId, rawCode) {
    const code = parseScanCode(rawCode);

    let cardId = code.id;
    if (code.prefix) {
        const ids = await findCardIdsByPrefix(merchantId, code.prefix);
        if (ids.length > 1) {
            throw new AppError('Hay más de una tarjeta con ese código. Escanea el QR o busca al cliente por su celular.', 409, 'CODE_AMBIGUOUS');
        }
        cardId = ids[0];
    }

    const row = cardId ? await findCardForScan(merchantId, cardId) : null;
    if (!row) throw (await cardExistsInAnyMerchant(code)) ? OTHER_MERCHANT() : NOT_FOUND();

    const dailyMax = row.stamp_mode === STAMP_MODES.VISIT ? 1 : row.max_stamps_per_day;
    const today = await stampsGivenToday(row.id);
    const missing = Math.max(0, row.stamps_required - row.current_stamps);
    const state = scanState(row);

    return {
        state,
        card: {
            id: row.id,
            shortCode: cardShortCode(row.id),
            currentStamps: row.current_stamps,
            stampsRequired: row.stamps_required,
            completedAt: row.completed_at,
            rewardExpiresAt: row.reward_expires_at,
            lastStampAt: row.last_stamp_at,
            cycle: row.cycle,
            rewardsRedeemed: row.rewards_redeemed,
        },
        customer: { id: row.customer_id, name: row.customer_name, phone: row.customer_phone },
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
        today: {
            stamps: today,
            dailyMax,
            // Cuántos sellos puede recibir ahora mismo (límite del día y lo que le falta).
            available: state === 'active' ? Math.max(0, Math.min(dailyMax - today, missing)) : 0,
        },
    };
}
