'use client';

import { createContext, useContext } from 'react';

/** Sesión ya validada por el layout del panel: { user, merchant }. */
export const SessionContext = createContext(null);

export function usePanelSession() {
    const session = useContext(SessionContext);
    if (!session) throw new Error('usePanelSession debe usarse dentro del layout del panel');
    return session;
}

export const ROLE_LABELS = { owner: 'Dueño', staff: 'Empleado', superadmin: 'Superadmin' };

/** "Café Central" → "CC", "Barbería" → "BA". */
export function initialsOf(name = '') {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}
