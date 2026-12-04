'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { copyText } from '@/lib/clipboard';

/** Muestra la contraseña temporal una sola vez, con botón para copiarla (FID-13). */
export function TemporaryPassword({ name, email, password }) {
    const [copied, setCopied] = useState(false);

    const message = `Hola ${name}, ya tienes acceso a Rebono.\nCorreo: ${email}\nContraseña temporal: ${password}\nAl entrar te pedirá cambiarla.`;

    const copy = async (text) => {
        try {
            await copyText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    };

    return (
        <div className="grid gap-4">
            <div className="rounded-xl bg-navy p-4 text-center">
                <div className="text-xs font-medium text-navy-muted">Contraseña temporal</div>
                <div className="mt-1 font-mono text-2xl font-bold tracking-wider text-primary select-all">{password}</div>
            </div>
            <p className="text-sm text-muted-foreground">
                Compártela con <span className="font-semibold text-foreground">{name}</span> por WhatsApp.{' '}
                <span className="font-semibold text-foreground">No se volverá a mostrar.</span> Al entrar, Rebono le pedirá cambiarla.
            </p>
            <Button type="button" onClick={() => copy(message)}>
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? 'Mensaje copiado' : 'Copiar mensaje para WhatsApp'}
            </Button>
        </div>
    );
}
