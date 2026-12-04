'use client';

import { useEffect, useState } from 'react';
import { publicApi } from '@/lib/api';

/** Datos públicos del enlace /r/<código>: comercio y programa. */
export function useRegistration(code) {
    const [state, setState] = useState({ loading: true, data: null, error: null });

    useEffect(() => {
        let alive = true;
        publicApi
            .getRegistration(String(code).toLowerCase())
            .then((data) => alive && setState({ loading: false, data, error: null }))
            .catch((error) => alive && setState({ loading: false, data: null, error }));
        return () => {
            alive = false;
        };
    }, [code]);

    return state;
}
