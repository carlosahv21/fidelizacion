// Cliente del API. La sesión viaja en la cookie httpOnly "rebono_session",
// por eso todas las peticiones van con credentials: 'include'.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
    constructor(status, body) {
        super(body?.message || 'Ocurrió un error inesperado');
        this.status = status;
        this.code = body?.code ?? null;
        this.fields = body?.data?.fields ?? null;
    }
}

export async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method,
            credentials: 'include',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError(0, { message: 'No se pudo conectar con el servidor. Revisa tu conexión.' });
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, json);
    return json?.data ?? null;
}

export const authApi = {
    me: () => api('/auth/me'),
    login: (values) => api('/auth/login', { method: 'POST', body: values }),
    register: (values) => api('/auth/register', { method: 'POST', body: values }),
    logout: () => api('/auth/logout', { method: 'POST' }),
};
