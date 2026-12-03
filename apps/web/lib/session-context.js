'use client';

import { createContext, useContext } from 'react';

/** Sesión ya validada por el layout del panel: { user, merchant, refreshSession }. */
export const SessionContext = createContext(null);

export function usePanelSession() {
    const session = useContext(SessionContext);
    if (!session) throw new Error('usePanelSession debe usarse dentro del layout del panel');
    return session;
}

export const ROLE_LABELS = { owner: 'Dueño', staff: 'Empleado', superadmin: 'Superadmin' };

/** Texto blanco o navy según qué contraste mejor con el color de fondo. */
export function readableTextOn(hex = '#6A4CE0') {
    const n = parseInt(hex.replace('#', ''), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? '#16173D' : '#FFFFFF';
}

/** "Café Central" → "CC", "Barbería" → "BA". */
export function initialsOf(name = '') {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}
