// Constantes de dominio compartidas entre backend y web.
// Las migraciones NO las importan a propósito: una migración ya aplicada debe
// quedar congelada aunque estos valores cambien después.

/** Roles de usuario. superadmin no pertenece a ningún comercio. */
export const ROLES = Object.freeze({
    SUPERADMIN: 'superadmin',
    OWNER: 'owner', // dueño del comercio: configura todo
    STAFF: 'staff', // empleado: escanea, pone sellos y redime
});

export const MERCHANT_STATUS = Object.freeze({
    ACTIVE: 'active',
    SUSPENDED: 'suspended',
});

export const CARD_STATUS = Object.freeze({
    ACTIVE: 'active',
    BLOCKED: 'blocked',
});

/** Tipos de movimiento de una tarjeta. Los movimientos solo se insertan. */
export const TRANSACTION_TYPES = Object.freeze({
    STAMP: 'stamp',
    REDEMPTION: 'redemption',
    ADJUSTMENT: 'adjustment',
    EXPIRATION: 'expiration', // FID-15: premio vencido sin reclamar; la tarjeta vuelve a 0
    MIGRATION: 'migration', // FID-26: sellos traídos de la tarjeta de cartón
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value);

export {
    registerSchema,
    loginSchema,
    memberCreateSchema,
    memberUpdateSchema,
    accountProfileSchema,
    changePasswordSchema,
    PASSWORD_MIN,
    PASSWORD_MAX,
} from './auth.js';
export {
    ADMIN_ACTIONS,
    ADMIN_ACTION_LABELS,
    ADMIN_INACTIVE_MERCHANT_DAYS,
    ADMIN_WALLET_RETRY_LIMIT,
    suspendMerchantSchema,
    adminCreateMerchantSchema,
    noticeSchema,
} from './admin.js';
export {
    MERCHANT_CATEGORIES,
    MERCHANT_CATEGORY_VALUES,
    BRAND_COLOR_PRESETS,
    DEFAULT_BRAND_COLOR,
    DEFAULT_OPENING_TIME,
    DEFAULT_CLOSING_TIME,
    merchantProfileSchema,
} from './merchant.js';
export {
    STAMPS_MIN,
    STAMPS_MAX,
    STAMP_ICONS,
    STAMP_ICON_IDS,
    PROGRAM_TEMPLATES,
    PROGRAM_TEMPLATE_IDS,
    BANNER_WIDTH,
    BANNER_HEIGHT,
    suggestTemplate,
    findTemplate,
    findStampIcon,
    programSchema,
    buildStampBannerSvg,
    APP_TIMEZONE,
    STAMP_MODES,
    STAMP_MODE_OPTIONS,
    DAILY_STAMPS_MIN,
    DAILY_STAMPS_MAX,
    DEFAULT_DAILY_STAMPS_PURCHASE,
    REWARD_EXPIRY_MIN,
    REWARD_EXPIRY_MAX,
    DEFAULT_REWARD_EXPIRY_DAYS,
    CONDITIONS_MAX,
    REWARD_REMINDER_DAYS,
    defaultRulesFor,
    formatShortDate,
    stampsLabel,
    describeProgramRules,
    INACTIVE_DAYS_DEFAULT,
    INACTIVE_DAYS_MIN,
    INACTIVE_DAYS_MAX,
    REACTIVATION_MESSAGE_MAX,
    RECOVERY_WINDOW_DAYS,
    REACTIVATION_DEFAULTS,
    REACTIVATION_VARIABLES,
    renderReactivationMessage,
} from './programs.js';
export {
    normalizeColombianMobile,
    formatColombianMobile,
    customerSignupSchema,
    customerCreateSchema,
    customerUpdateSchema,
    TRASH_RETENTION_DAYS,
    ANONYMIZED_CUSTOMER_NAME,
    CUSTOMER_SORTS,
    CUSTOMER_FILTERS,
    CUSTOMER_PAGE_SIZES,
    DEFAULT_CUSTOMER_PAGE_SIZE,
    formatRelativeDays,
    walletShareMessage,
    whatsappLink,
} from './customers.js';
export { CONSENT_VERSION, CONSENT_UPDATED_AT, consentLabel, buildPrivacyPolicy } from './privacy.js';

/** Código corto de la tarjeta (primeros 8 caracteres del id), el que se ve bajo el QR del pase. */
export const cardShortCode = (cardId) => String(cardId).replace(/-/g, '').slice(0, 8).toUpperCase();

// ── Historial de movimientos (FID-24) ─────────────────────────────────

/** Desde dónde se hizo un movimiento. */
export const TRANSACTION_ORIGINS = Object.freeze({
    SCANNER_QR: 'escaner_qr',
    SCANNER_CODE: 'escaner_codigo',
    SCANNER_SEARCH: 'escaner_busqueda',
    CUSTOMERS: 'clientes',
    SYSTEM: 'sistema',
});

export const TRANSACTION_ORIGIN_LABELS = Object.freeze({
    escaner_qr: 'Escáner (QR)',
    escaner_codigo: 'Escáner (código)',
    escaner_busqueda: 'Escáner (búsqueda)',
    clientes: 'Clientes',
    sistema: 'Sistema',
});

export const TRANSACTION_TYPE_LABELS = Object.freeze({
    stamp: 'Sello',
    redemption: 'Canje',
    expiration: 'Vencimiento',
    adjustment: 'Ajuste',
    migration: 'Migración',
});

const _timeFormatter = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true });

/** Hora en Colombia: "3:42 p. m." */
export const formatTime = (value) => _timeFormatter.format(new Date(value));

// ── Prevención de fraude (FID-25) ─────────────────────────────────────

/** Si la tarjeta recibió un sello hace menos de esto, el panel pide confirmar otro. */
export const RECENT_STAMP_MINUTES = 2;

// ── Notificaciones del panel (FID-48) ─────────────────────────────────

export const NOTIFICATION_KINDS = Object.freeze({
    ALERT: 'alert',
    WALLET_ERROR: 'wallet_error',
    NEW_CUSTOMERS: 'new_customers',
    EXPIRING_REWARDS: 'expiring_rewards',
    INACTIVE_WEEKLY: 'inactive_weekly',
    USER_LOCKED: 'user_locked',
    REBONO: 'rebono',
});

export const NOTIFICATION_AUDIENCES = Object.freeze({ OWNER: 'owner', ALL: 'all' });

/** Cada cuánto el panel revisa si hay notificaciones nuevas. */
export const NOTIFICATION_POLL_SECONDS = 60;
/** Las notificaciones más viejas que esto se borran solas. */
export const NOTIFICATION_RETENTION_DAYS = 90;
/** "Premios por vencer": los que vencen dentro de estos días. */
export const EXPIRING_REWARDS_NOTICE_DAYS = 7;
