'use client';

import { useEffect, useState } from 'react';
import { authApi } from '@/lib/api';

/**
 * Consulta la sesión actual (GET /auth/me).
 * status: 'loading' | 'authenticated' | 'unauthenticated' | 'error'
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

    return state;
}
