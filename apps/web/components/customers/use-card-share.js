'use client';

import { useState } from 'react';
import { walletShareMessage, whatsappLink } from '@rebono/shared';
import { cardsApi } from '@/lib/api';
import { copyText } from '@/lib/clipboard';

/** Enviar por WhatsApp o copiar el enlace de Google Wallet de la tarjeta de un cliente (FID-19). */
export function useCardShare(customer, merchantName) {
    const [busy, setBusy] = useState(null); // 'whatsapp' | 'copy'
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState(null);

    // El enlace se pide al momento: así siempre es el de la tarjeta actual.
    const getLink = async () => (await cardsApi.googleWalletLink(customer.card.id)).saveUrl;

    const sendWhatsapp = async () => {
        setError(null);
        // Se abre la ventana antes de esperar al API: si no, el navegador la bloquea.
        const win = window.open('', '_blank');
        setBusy('whatsapp');
        try {
            const saveUrl = await getLink();
            const url = whatsappLink(customer.phone, walletShareMessage({ customerName: customer.name, merchantName, saveUrl }));
            if (win) win.location.href = url;
            else window.location.href = url;
        } catch (err) {
            win?.close();
            setError(err.message);
        } finally {
            setBusy(null);
        }
    };

    const copyLink = async () => {
        setError(null);
        setBusy('copy');
        try {
            await copyText(await getLink());
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            setError(err.message || 'No se pudo copiar el enlace');
        } finally {
            setBusy(null);
        }
    };

    return { busy, copied, error, sendWhatsapp, copyLink };
}
