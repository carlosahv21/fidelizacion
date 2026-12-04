'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { publicApi } from '@/lib/api';
import { MerchantAvatar } from '@/components/panel/merchant-avatar';
import { CardPreview } from '@/components/program/card-preview';
import { CardDetailsPreview } from '@/components/program/card-details-preview';

function PoweredBy() {
    return (
        <div className="flex items-center justify-center gap-1.5 pt-2 text-xs text-muted-foreground">
            <Image src="/brand/rebono-mark.png" alt="" width={176} height={160} className="h-auto w-5" />
            Tarjetas digitales con <span className="font-semibold text-foreground">Rebono</span>
        </div>
    );
}

function Message({ title, children }) {
    return (
        <div className="grid gap-2 rounded-2xl border bg-card px-5 py-6 text-center">
            <h1 className="font-display text-xl font-extrabold">{title}</h1>
            <p className="text-sm text-muted-foreground">{children}</p>
        </div>
    );
}

// Página pública del QR del local (FID-17). El formulario de registro llega en FID-18.
export default function RegistrationPage() {
    const { code } = useParams();
    const [state, setState] = useState({ loading: true, data: null, error: null });

    useEffect(() => {
        publicApi
            .getRegistration(String(code).toLowerCase())
            .then((data) => setState({ loading: false, data, error: null }))
            .catch((error) => setState({ loading: false, data: null, error }));
    }, [code]);

    let content;
    if (state.loading) {
        content = (
            <div className="flex justify-center py-16 text-muted-foreground">
                <Loader2 className="size-6 animate-spin text-accent" aria-label="Cargando" />
            </div>
        );
    } else if (state.error?.code === 'LINK_INACTIVE') {
        content = <Message title="Este enlace ya no está activo">Pide en el local el código QR actualizado.</Message>;
    } else if (state.error?.status === 404) {
        content = <Message title="Este enlace no existe">Revisa que el enlace esté completo o escanea de nuevo el código del local.</Message>;
    } else if (state.error) {
        content = <Message title="No pudimos cargar la página">{state.error.message}</Message>;
    } else {
        const { merchant, program } = state.data;
        content = (
            <>
                <div className="flex flex-col items-center gap-2 text-center">
                    <MerchantAvatar name={merchant.name} logoUrl={merchant.logoUrl} brandColor={merchant.brandColor} className="size-14 rounded-2xl text-lg" />
                    <div className="text-sm font-semibold text-muted-foreground">{merchant.name}</div>
                    <h1 className="font-display text-[26px] leading-tight font-extrabold">
                        Junta {program.stampsRequired} sellos y gana {program.rewardDescription.charAt(0).toLowerCase() + program.rewardDescription.slice(1)}
                    </h1>
                </div>
                <CardPreview merchant={merchant} values={program} filled={0} />
                <div className="rounded-2xl border border-dashed bg-card px-5 py-4 text-center text-sm text-muted-foreground">
                    Muy pronto podrás registrarte aquí y recibir tu tarjeta.
                </div>
                <CardDetailsPreview values={program} filled={0} />
            </>
        );
    }

    return (
        <main className="min-h-dvh bg-background px-4 py-8">
            <div className="mx-auto flex w-full max-w-md flex-col gap-5">
                {content}
                <PoweredBy />
            </div>
        </main>
    );
}
