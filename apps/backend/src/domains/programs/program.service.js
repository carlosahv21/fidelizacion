import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import { syncProgramToWallet } from '#services/googleWallet/googleWallet.service.js';
import { notifyRewardReady } from '#services/googleWallet/walletNotifications.js';
import { ensureRegistrationLink } from '#domains/registration/registration.service.js';
import {
    findActiveProgram,
    completeCardsReachingGoal,
    countPendingRewards,
    findProgram,
    insertProgram,
    maxStampsInProgram,
    updateProgram,
} from './programs.repository.js';

export const toProgramPayload = (row) =>
    row && {
        id: row.id,
        name: row.name,
        stampsRequired: row.stamps_required,
        rewardDescription: row.reward_description,
        template: row.template,
        backgroundColor: row.background_color,
        stampIcon: row.stamp_icon,
        designVersion: row.design_version,
        stampMode: row.stamp_mode,
        maxStampsPerDay: row.max_stamps_per_day,
        rewardExpiryDays: row.reward_expiry_days,
        inactiveDays: row.inactive_days,
        reactivationEnabled: row.reactivation_enabled,
        reactivationMessage: row.reactivation_message,
        reactivationMessageEmpty: row.reactivation_message_empty,
        conditions: row.conditions,
        inGoogleWallet: Boolean(row.google_wallet_class_id),
    };

export async function getActiveProgram(merchantId) {
    return toProgramPayload(await findActiveProgram(merchantId));
}

export async function createProgram(merchantId, data) {
    if (await findActiveProgram(merchantId)) {
        throw new AppError('Tu comercio ya tiene un programa activo', 409, 'PROGRAM_EXISTS');
    }

    let id;
    try {
        id = await insertProgram(merchantId, data);
    } catch (err) {
        // Dos creaciones simultáneas: lo frena el índice parcial único.
        if (err.code === '23505') throw new AppError('Tu comercio ya tiene un programa activo', 409, 'PROGRAM_EXISTS');
        throw err;
    }
    // FID-17: el programa nace con su enlace de registro (el del QR).
    await ensureRegistrationLink(merchantId, id);
    return toProgramPayload(await findProgram(merchantId, id));
}

// Lo que cambia el dibujo del banner: si cambia, Google debe volver a descargarlo.
const DESIGN_FIELDS = [
    ['stamps_required', 'stampsRequired'],
    ['template', 'template'],
    ['background_color', 'backgroundColor'],
    ['stamp_icon', 'stampIcon'],
];

export async function editProgram(merchantId, programId, data) {
    let completedNow = [];
    await knex.transaction(async (trx) => {
        const current = await findProgram(merchantId, programId, trx);
        if (!current) throw new AppError('Programa no encontrado', 404, 'NOT_FOUND');

        const maxStamps = await maxStampsInProgram(merchantId, programId, trx);
        if (data.stampsRequired < maxStamps) {
            throw new AppError(
                `Hay clientes con ${maxStamps} sellos: el programa no puede pedir menos de ${maxStamps}`,
                409,
                'STAMPS_BELOW_CUSTOMERS'
            );
        }

        // Subir la meta le quitaría el premio ya ganado a quien completó la tarjeta.
        if (data.stampsRequired > current.stamps_required) {
            const pending = await countPendingRewards(merchantId, programId, trx);
            if (pending > 0) {
                throw new AppError(
                    `${pending === 1 ? 'Hay 1 cliente' : `Hay ${pending} clientes`} con el premio pendiente de reclamar: podrás subir los sellos cuando lo reclamen o venza`,
                    409,
                    'REWARDS_PENDING'
                );
            }
        }

        // Las reglas nuevas aplican desde ahora: los sellos y los plazos de premios
        // ya ganados no cambian.
        const bumpDesign = DESIGN_FIELDS.some(([col, key]) => String(current[col]).toUpperCase() !== String(data[key]).toUpperCase());
        await updateProgram(merchantId, programId, data, { bumpDesign }, trx);
        completedNow = await completeCardsReachingGoal(merchantId, programId, trx);
    });

    const walletSync = await syncProgramToWallet(merchantId, programId);
    for (const cardId of completedNow) await notifyRewardReady(merchantId, cardId);
    return { program: toProgramPayload(await findProgram(merchantId, programId)), walletSync };
}
