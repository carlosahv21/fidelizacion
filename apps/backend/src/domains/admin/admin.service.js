// Panel de superadministrador (FID-35).
import { randomUUID } from 'crypto';
import knex from '#config/knex.js';
import AppError from '#shared/utils/AppError.js';
import {
    ADMIN_ACTIONS,
    ADMIN_INACTIVE_MERCHANT_DAYS,
    ADMIN_WALLET_RETRY_LIMIT,
    MERCHANT_STATUS,
    NOTIFICATION_KINDS,
    ROLES,
} from '@rebono/shared';
import { EMAIL_TAKEN, hashPassword } from '#domains/auth/auth.service.js';
import { createMerchant as insertMerchant } from '#domains/merchants/merchants.repository.js';
import { createUserWithFlags, emailExists, setPassword } from '#domains/users/users.repository.js';
import { generateTemporaryPassword } from '#domains/team/team.service.js';
import { notify } from '#domains/notifications/notifications.service.js';
import { syncCardToWallet, syncProgramClass } from '#services/googleWallet/googleWallet.service.js';
import { retryNow } from '#services/googleWallet/walletSyncState.js';
import {
    activeProgramAll,
    dailySeries,
    deleteNotice as deleteNoticeRow,
    findMerchantAll,
    findNotice,
    findOwnerAll,
    globalMetrics,
    inactiveMerchantsAll,
    incidentsByMerchantAll,
    incidentsOfMerchantAll,
    insertAction,
    listActions,
    listMerchantsAll,
    listNotices,
    merchantExists,
    pendingCardIdsAll,
    pendingProgramIdsAll,
    setMerchantStatus,
    teamAll,
    unlockUser,
} from './admin.repository.js';

const NOT_FOUND = () => new AppError('Comercio no encontrado', 404, 'NOT_FOUND');

const page = ({ page: p, pageSize }, max = 100) => {
    const limit = Math.min(Math.max(Number(pageSize) || 25, 1), max);
    const current = Math.max(Number(p) || 1, 1);
    return { limit, offset: (current - 1) * limit, page: current };
};

const owner = (r) => (r.owner_email ? { name: r.owner_name, email: r.owner_email, phone: r.owner_phone } : null);

const toMerchantRow = (r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    status: r.status,
    createdAt: r.created_at,
    suspendedReason: r.suspended_reason,
    owner: owner(r),
    customers: r.customers,
    walletCards: r.wallet_cards,
    stamps30d: r.stamps_30d,
    lastActivityAt: r.last_activity_at,
});

// ── Métricas ──────────────────────────────────────────────────────────

export async function getMetrics() {
    const [m, series, inactive] = await Promise.all([globalMetrics(), dailySeries(), inactiveMerchantsAll(ADMIN_INACTIVE_MERCHANT_DAYS)]);
    return {
        merchants: { active: m.merchants_active, suspended: m.merchants_suspended, new30d: m.merchants_new_30d },
        customers: m.customers,
        walletCards: m.wallet_cards,
        stamps: { today: m.stamps_today, d7: m.stamps_7d, d30: m.stamps_30d },
        redemptions: { today: m.redemptions_today, d7: m.redemptions_7d, d30: m.redemptions_30d },
        series,
        inactiveDays: ADMIN_INACTIVE_MERCHANT_DAYS,
        inactiveMerchants: inactive.map((r) => ({
            id: r.id,
            name: r.name,
            createdAt: r.created_at,
            owner: owner(r),
            lastActivityAt: r.last_activity_at,
        })),
    };
}

// ── Comercios ─────────────────────────────────────────────────────────

export async function getMerchants(query) {
    const { limit, offset, page: current } = page(query);
    const status = Object.values(MERCHANT_STATUS).includes(query.status) ? query.status : null;
    const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
    const { rows, total } = await listMerchantsAll({ search, status, limit, offset });
    return { items: rows.map(toMerchantRow), total, page: current, pageSize: limit };
}

export async function getMerchant(merchantId) {
    const row = await findMerchantAll(merchantId);
    if (!row) throw NOT_FOUND();
    const [program, team, incidents, actions] = await Promise.all([
        activeProgramAll(merchantId),
        teamAll(merchantId),
        incidentsOfMerchantAll(merchantId),
        listActions({ merchantId, limit: 10, offset: 0 }),
    ]);
    return {
        ...toMerchantRow(row),
        category: row.category,
        phone: row.phone,
        address: row.address,
        city: row.city,
        instagram: row.instagram,
        suspendedAt: row.suspended_at,
        redemptions30d: row.redemptions_30d,
        rewardsReady: row.rewards_ready,
        program: program
            ? {
                  id: program.id,
                  name: program.name,
                  stampsRequired: program.stamps_required,
                  reward: program.reward_description,
                  stampMode: program.stamp_mode,
                  rewardExpiryDays: program.reward_expiry_days,
                  createdAt: program.created_at,
                  walletSyncStatus: program.wallet_sync_status,
              }
            : null,
        team: team.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            phone: u.phone,
            isActive: u.is_active,
            mustChangePassword: u.must_change_password,
            isLocked: Boolean(u.is_locked),
            lastLoginAt: u.last_login_at,
        })),
        incidents: toIncidents(incidents),
        recentActions: actions.rows.map(toAction),
    };
}

/** Suspender o reactivar, con motivo obligatorio. Suspender corta las sesiones en la siguiente petición. */
export async function setStatus(merchantId, status, reason, adminUserId) {
    const merchant = await merchantExists(merchantId);
    if (!merchant) throw NOT_FOUND();
    const current = await findMerchantAll(merchantId);
    if (current.status === status) {
        throw new AppError(status === MERCHANT_STATUS.SUSPENDED ? 'El comercio ya está suspendido' : 'El comercio ya está activo', 409, 'SAME_STATUS');
    }
    await knex.transaction(async (trx) => {
        await setMerchantStatus(trx, merchantId, { status, reason });
        await insertAction(trx, {
            adminUserId,
            action: status === MERCHANT_STATUS.SUSPENDED ? ADMIN_ACTIONS.MERCHANT_SUSPENDED : ADMIN_ACTIONS.MERCHANT_REACTIVATED,
            merchantId,
            detail: { reason },
        });
    });
    return getMerchant(merchantId);
}

/** Contraseña temporal para el dueño. Se devuelve UNA vez y no se guarda en el registro. */
export async function resetOwnerPassword(merchantId, adminUserId) {
    if (!(await merchantExists(merchantId))) throw NOT_FOUND();
    const ownerRow = await findOwnerAll(merchantId);
    if (!ownerRow) throw new AppError('Este comercio no tiene dueño', 404, 'NO_OWNER');

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    await knex.transaction(async (trx) => {
        await setPassword(ownerRow.id, passwordHash, { mustChangePassword: true }, trx);
        await unlockUser(trx, ownerRow.id);
        await insertAction(trx, {
            adminUserId,
            action: ADMIN_ACTIONS.OWNER_PASSWORD_RESET,
            merchantId,
            detail: { ownerName: ownerRow.name, ownerEmail: ownerRow.email },
        });
    });
    return { owner: { name: ownerRow.name, email: ownerRow.email }, temporaryPassword };
}

/** Alta manual de un comercio con su dueño y una contraseña temporal. */
export async function createMerchant({ businessName, ownerName, email }, adminUserId) {
    if (await emailExists(email)) throw EMAIL_TAKEN();
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    let merchantId;
    try {
        merchantId = await knex.transaction(async (trx) => {
            const merchant = await insertMerchant(trx, businessName);
            await createUserWithFlags(trx, {
                merchantId: merchant.id,
                role: ROLES.OWNER,
                name: ownerName,
                email,
                passwordHash,
                mustChangePassword: true,
            });
            await insertAction(trx, {
                adminUserId,
                action: ADMIN_ACTIONS.MERCHANT_CREATED,
                merchantId: merchant.id,
                detail: { businessName, ownerName, ownerEmail: email },
            });
            return merchant.id;
        });
    } catch (err) {
        if (err.code === '23505' && err.constraint === 'users_email_lower_unique') throw EMAIL_TAKEN();
        throw err;
    }
    return { merchant: await getMerchant(merchantId), owner: { name: ownerName, email }, temporaryPassword };
}

// ── Incidencias ───────────────────────────────────────────────────────

function toIncidents(r) {
    return {
        cardErrors: r.card_errors,
        cardsPending: r.cards_pending,
        programErrors: r.program_errors,
        walletNoticesFailed: r.wallet_notices_failed,
        remindersFailed: r.reminders_failed,
        lockedUsers: typeof r.locked_users === 'number' ? r.locked_users : 0,
        lastErrors: r.lastErrors?.map((e) => ({ cardId: e.id, error: e.wallet_sync_error, since: e.wallet_pending_since })) ?? [],
        lockedUserList: r.lockedUsers?.map((u) => ({ name: u.name, email: u.email, until: u.locked_until })) ?? [],
    };
}

export async function getIncidents() {
    const rows = await incidentsByMerchantAll();
    return rows.map((r) => ({ id: r.id, name: r.name, status: r.status, ...toIncidents(r) }));
}

/** "Reintentar Wallet": todo lo pendiente o con error vuelve a intentarse; se envían ya hasta el tope. */
export async function retryWallet(merchantId, adminUserId) {
    if (!(await merchantExists(merchantId))) throw NOT_FOUND();
    await retryNow('cards', { merchant_id: merchantId });
    await retryNow('loyalty_programs', { merchant_id: merchantId });

    for (const id of await pendingProgramIdsAll(merchantId, 20)) await syncProgramClass(merchantId, id);
    const cards = await pendingCardIdsAll(merchantId, ADMIN_WALLET_RETRY_LIMIT);
    let ok = 0;
    for (const id of cards) if ((await syncCardToWallet(merchantId, id)) === 'ok') ok += 1;

    await insertAction(knex, { adminUserId, action: ADMIN_ACTIONS.WALLET_RETRY, merchantId, detail: { attempted: cards.length, ok } });
    const after = toIncidents(await incidentsOfMerchantAll(merchantId));
    const message =
        cards.length === 0
            ? 'No había tarjetas pendientes'
            : ok === cards.length
              ? `Se actualizaron las ${ok} tarjetas`
              : `Se actualizaron ${ok} de ${cards.length} tarjetas; el resto se seguirá reintentando`;
    return { message, incidents: after };
}

// ── Avisos de Rebono ──────────────────────────────────────────────────

export async function getNotices() {
    const rows = await listNotices({ limit: 100 });
    return rows.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        link: r.link,
        audience: r.audience,
        merchant: r.merchant_id ? { id: r.merchant_id, name: r.merchant_name } : null,
        createdAt: r.created_at,
        reads: r.reads,
    }));
}

export async function createNotice({ title, body, link, merchantId, audience }, adminUserId) {
    if (merchantId && !(await merchantExists(merchantId))) throw NOT_FOUND();
    const result = await notify({
        merchantId,
        kind: NOTIFICATION_KINDS.REBONO,
        dedupeKey: `rebono:${randomUUID()}`,
        title,
        body,
        link,
        audience,
        mode: 'once',
    });
    if (!result) throw new AppError('No se pudo enviar el aviso', 500, 'NOTICE_FAILED');
    await insertAction(knex, {
        adminUserId,
        action: ADMIN_ACTIONS.NOTICE_CREATED,
        merchantId,
        detail: { noticeId: result.id, title, audience, toAll: !merchantId },
    });
    return getNotices();
}

export async function deleteNotice(id, adminUserId) {
    const notice = await findNotice(id);
    if (!notice) throw new AppError('Aviso no encontrado', 404, 'NOT_FOUND');
    await knex.transaction(async (trx) => {
        await deleteNoticeRow(trx, id);
        await insertAction(trx, {
            adminUserId,
            action: ADMIN_ACTIONS.NOTICE_DELETED,
            merchantId: notice.merchant_id,
            detail: { noticeId: id, title: notice.title },
        });
    });
    return getNotices();
}

// ── Registro ──────────────────────────────────────────────────────────

const toAction = (r) => ({
    id: r.id,
    action: r.action,
    detail: r.detail,
    createdAt: r.created_at,
    merchant: r.merchant_id ? { id: r.merchant_id, name: r.merchant_name } : null,
    adminName: r.admin_name,
});

export async function getActions(query) {
    const { limit, offset, page: current } = page(query);
    const action = typeof query.action === 'string' && Object.values(ADMIN_ACTIONS).includes(query.action) ? query.action : null;
    const { rows, total } = await listActions({ action, limit, offset });
    return { items: rows.map(toAction), total, page: current, pageSize: limit };
}
