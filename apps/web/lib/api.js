// Cliente del API. La sesión viaja en la cookie httpOnly "rebono_session",
// por eso todas las peticiones van con credentials: 'include'.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
    constructor(status, body) {
        super(body?.message || 'Ocurrió un error inesperado');
        this.status = status;
        this.code = body?.code ?? null;
        this.fields = body?.data?.fields ?? null;
        this.data = body?.data ?? null;
    }
}

export async function api(path, { method = 'GET', body } = {}) {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    let res;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method,
            credentials: 'include',
            // FormData (archivos) viaja tal cual: el navegador pone el Content-Type con el boundary.
            headers: body && !isFormData ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
        });
    } catch {
        throw new ApiError(0, { message: 'No se pudo conectar con el servidor. Revisa tu conexión.' });
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, json);
    return json?.data ?? null;
}

/** Descarga un archivo del API (con la sesión) y lo guarda con `filename`. */
export async function apiDownload(path, filename) {
    const blob = await apiBlob(path);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Pide un archivo (imagen, PDF) al API con la sesión y lo devuelve como Blob. */
export async function apiBlob(path) {
    let res;
    try {
        res = await fetch(`${API_URL}${path}`, { credentials: 'include' });
    } catch {
        throw new ApiError(0, { message: 'No se pudo conectar con el servidor. Revisa tu conexión.' });
    }
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
    return res.blob();
}

export const authApi = {
    me: () => api('/auth/me'),
    login: (values) => api('/auth/login', { method: 'POST', body: values }),
    register: (values) => api('/auth/register', { method: 'POST', body: values }),
    logout: () => api('/auth/logout', { method: 'POST' }),
};

export const merchantApi = {
    getProfile: () => api('/merchant/profile'),
    updateProfile: (values) => api('/merchant/profile', { method: 'PUT', body: values }),
    uploadLogo: (file) => {
        const form = new FormData();
        form.append('logo', file);
        return api('/merchant/logo', { method: 'POST', body: form });
    },
    deleteLogo: () => api('/merchant/logo', { method: 'DELETE' }),
};

export const teamApi = {
    list: () => api('/team'),
    add: (values) => api('/team', { method: 'POST', body: values }),
    update: (id, changes) => api(`/team/${id}`, { method: 'PATCH', body: changes }),
    resetPassword: (id) => api(`/team/${id}/reset-password`, { method: 'POST' }),
};

export const accountApi = {
    updateProfile: (values) => api('/account/profile', { method: 'PATCH', body: values }),
    changePassword: (values) => api('/account/password', { method: 'POST', body: values }),
};

export const programsApi = {
    getActive: () => api('/programs/active'),
    create: (values) => api('/programs', { method: 'POST', body: values }),
    update: (id, values) => api(`/programs/${id}`, { method: 'PUT', body: values }),
};

// Enlace de registro, QR y afiche (FID-17).
export const registrationApi = {
    getLink: (programId) => api(`/programs/${programId}/registration-link`),
    regenerate: (programId) => api(`/programs/${programId}/registration-link/regenerate`, { method: 'POST' }),
    qrBlob: (programId) => apiBlob(`/programs/${programId}/registration-link/qr.png`),
    downloadQr: (programId, filename) => apiDownload(`/programs/${programId}/registration-link/qr.png`, filename),
    downloadPoster: (programId, filename) => apiDownload(`/programs/${programId}/registration-link/poster.pdf`, filename),
};

// Páginas públicas sin sesión (FID-17/18).
export const publicApi = {
    getRegistration: (code) => api(`/public/r/${encodeURIComponent(code)}`),
    register: (code, values) => api(`/public/r/${encodeURIComponent(code)}/registro`, { method: 'POST', body: values }),
};

// Clientes y envío de la tarjeta (FID-19).
export const customersApi = {
    /** params: { q, filter, sort, dir, page, pageSize } */
    list: (params = {}) => api(`/customers?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v ?? '')]))}`),
    create: (values) => api('/customers', { method: 'POST', body: values }),
    update: (id, values) => api(`/customers/${id}`, { method: 'PATCH', body: values }),
    // Papelera (FID-28), solo dueño.
    moveToTrash: (id) => api(`/customers/${id}`, { method: 'DELETE' }),
    trash: (params = {}) => api(`/customers/trash?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v ?? '')]))}`),
    /** FID-30: { enabled } = recibe o no recordatorios de reactivación. */
    setReminders: (id, enabled) => api(`/customers/${id}/reminders`, { method: 'PATCH', body: { enabled } }),
    restore: (id) => api(`/customers/${id}/restore`, { method: 'POST' }),
    purge: (id) => api(`/customers/${id}/permanent`, { method: 'DELETE' }),
};

export const cardsApi = {
    /** Escáner (FID-21): uuid del QR o código corto de 8 caracteres. */
    lookup: (code) => api(`/cards/lookup?code=${encodeURIComponent(code)}`),
    /** Sellos (FID-22). */
    // FID-25: idempotencyKey evita sellos dobles; confirmRecent confirma un sello seguido.
    stamp: (cardId, quantity, origin, { idempotencyKey, confirmRecent } = {}) =>
        api(`/cards/${cardId}/stamps`, { method: 'POST', body: { quantity, origin, idempotencyKey, confirmRecent } }),
    undoStamp: (cardId, transactionId) => api(`/cards/${cardId}/stamps/${transactionId}/undo`, { method: 'POST' }),
    /** Canje del premio (FID-23). cycle = vuelta que se está viendo (evita canjes dobles). */
    redeem: (cardId, cycle, origin, { idempotencyKey } = {}) =>
        api(`/cards/${cardId}/redeem`, { method: 'POST', body: { cycle, origin, idempotencyKey } }),
    // FID-26: sellos de la tarjeta de cartón (una vez por tarjeta).
    migrate: (cardId, { quantity, note, photo, origin, idempotencyKey }) => {
        const form = new FormData();
        form.append('quantity', String(quantity));
        if (note) form.append('note', note);
        if (origin) form.append('origin', origin);
        if (idempotencyKey) form.append('idempotencyKey', idempotencyKey);
        if (photo) form.append('photo', photo);
        return api(`/cards/${cardId}/migration`, { method: 'POST', body: form });
    },
    undoMigration: (cardId, transactionId) => api(`/cards/${cardId}/migration/${transactionId}/undo`, { method: 'POST' }),
    correctMigration: (cardId, { quantity, note }) => api(`/cards/${cardId}/migration`, { method: 'PUT', body: { quantity, note } }),
    /** Foto del cartón: se abre en otra pestaña (va con la sesión). */
    migrationPhotoUrl: (cardId, transactionId) => `${API_URL}/cards/${cardId}/migration/${transactionId}/photo`,
    /** FID-30: ¿se le puede enviar un recordatorio? / enviárselo. */
    reminderStatus: (cardId) => api(`/cards/${cardId}/reminder`),
    sendReminder: (cardId) => api(`/cards/${cardId}/reminder`, { method: 'POST' }),
    /** FID-20: reintentar ya la actualización del pase en Wallet. */
    walletSync: (cardId) => api(`/cards/${cardId}/wallet-sync`, { method: 'POST' }),
    /** Historial de la tarjeta (FID-24). */
    transactions: (cardId, params = {}) => api(`/cards/${cardId}/transactions?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]))}`),
    undoRedemption: (cardId, transactionId) => api(`/cards/${cardId}/redemptions/${transactionId}/undo`, { method: 'POST' }),
    googleWalletLink: (cardId) => api(`/cards/${cardId}/google-wallet`, { method: 'POST' }),
};

// Movimientos de todo el comercio (FID-24), solo dueño.
const toQuery = (params = {}) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]));

export const transactionsApi = {
    list: (params) => api(`/transactions?${toQuery(params)}`),
    exportCsv: (params, filename) => apiDownload(`/transactions/export.csv?${toQuery(params)}`, filename),
};

// Dashboard del comercio (FID-27). El empleado siempre recibe hoy.
export const dashboardApi = {
    get: (range) => api(`/dashboard?range=${encodeURIComponent(range)}`),
};

// "Actividad para revisar" (FID-25), solo dueño.
export const alertsApi = {
    list: () => api('/alerts'),
    count: () => api('/alerts/count'),
    reviewed: () => api('/alerts/reviewed'),
    /** { key, outcome: 'ok' | 'problem', note?, removeStamps? } */
    review: (payload) => api('/alerts/review', { method: 'POST', body: payload }),
};

// Estado de sincronización con Google Wallet (FID-20), solo dueño.
export const walletSyncApi = {
    summary: () => api('/wallet-sync/summary'),
    retry: () => api('/wallet-sync/retry', { method: 'POST' }),
};

// Panel de superadministrador (FID-35).
const qs = (params) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && q.set(k, String(v)));
    const s = q.toString();
    return s ? `?${s}` : '';
};
export const adminApi = {
    metrics: () => api('/admin/metrics'),
    merchants: (params = {}) => api(`/admin/merchants${qs(params)}`),
    merchant: (id) => api(`/admin/merchants/${id}`),
    /** { businessName, ownerName, email } */
    createMerchant: (payload) => api('/admin/merchants', { method: 'POST', body: payload }),
    suspend: (id, reason) => api(`/admin/merchants/${id}/suspend`, { method: 'POST', body: { reason } }),
    reactivate: (id, reason) => api(`/admin/merchants/${id}/reactivate`, { method: 'POST', body: { reason } }),
    resetOwnerPassword: (id) => api(`/admin/merchants/${id}/reset-owner-password`, { method: 'POST' }),
    walletRetry: (id) => api(`/admin/merchants/${id}/wallet-retry`, { method: 'POST' }),
    incidents: () => api('/admin/incidents'),
    notices: () => api('/admin/notices'),
    /** { title, body?, link?, merchantId?, audience } */
    createNotice: (payload) => api('/admin/notices', { method: 'POST', body: payload }),
    deleteNotice: (id) => api(`/admin/notices/${id}`, { method: 'DELETE' }),
    actions: (params = {}) => api(`/admin/actions${qs(params)}`),
};

// Notificaciones del panel (FID-48): dueño y empleado.
export const notificationsApi = {
    list: ({ page = 1, pageSize = 20 } = {}) => api(`/notifications?page=${page}&pageSize=${pageSize}`),
    unreadCount: () => api('/notifications/unread-count'),
    markRead: (id) => api(`/notifications/${id}/read`, { method: 'POST' }),
    markAllRead: () => api('/notifications/read-all', { method: 'POST' }),
};

// Clientes inactivos y recordatorios (FID-29 / FID-30), solo dueño.
export const reactivationApi = {
    preview: () => api('/reactivation/preview'),
    send: () => api('/reactivation/send', { method: 'POST' }),
};
