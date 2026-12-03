'use client';

import { useCallback, useEffect, useState } from 'react';
import { authApi } from '@/lib/api';

/**
 * Consulta la sesión actual (GET /auth/me).
 * status: 'loading' | 'authenticated' | 'unauthenticated' | 'error'
 * refresh(): vuelve a pedir la sesión sin pasar por 'loading' (p. ej. tras editar el perfil).
 */
export function useSession() {
    const [state, setState] = useState({ status: 'loading', session: null, error: null });

    useEffect(() => {
        let alive = true;
        authApi
            .me()
            .then((session) => alive && setState({ status: 'authenticated', session, error: null }))
            .catch((error) => {
                if (!alive) return;
                const status = error.status === 401 || error.status === 403 ? 'unauthenticated' : 'error';
                setState({ status, session: null, error });
            });
        return () => {
            alive = false;
        };
    }, []);

    const refresh = useCallback(async () => {
        try {
            const session = await authApi.me();
            setState({ status: 'authenticated', session, error: null });
        } catch (error) {
            const status = error.status === 401 || error.status === 403 ? 'unauthenticated' : 'error';
            setState({ status, session: null, error });
        }
    }, []);

    return { ...state, refresh };
}
