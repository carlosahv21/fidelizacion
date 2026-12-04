'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { MerchantAvatar } from '@/components/panel/merchant-avatar';
import { CardPreview } from '@/components/program/card-preview';
import { CardDetailsPreview } from '@/components/program/card-details-preview';
import { LinkError, PublicLoading, PublicMessage, PublicShell } from '@/components/registration/public-shell';
import { SignupForm } from '@/components/registration/signup-form';
import { useRegistration } from '@/components/registration/use-registration';

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

// Página pública del QR del local: el cliente se registra y recibe su tarjeta (FID-17/18).
export default function RegistrationPage() {
    const { code } = useParams();
    const { loading, data, error } = useRegistration(code);
    const [result, setResult] = useState(null);

    if (loading) return <PublicShell><PublicLoading /></PublicShell>;
    if (error) return <PublicShell><LinkError error={error} /></PublicShell>;

    const { merchant, program } = data;

    let action;
    if (result?.alreadyRegistered) {
        action = (
            <PublicMessage title="Ya tienes tarjeta aquí">
                Este celular ya está registrado en {merchant.name}. Pide en caja que te reenvíen tu tarjeta.
            </PublicMessage>
        );
    } else if (result) {
        action = (
            <PublicMessage title={`¡Listo, ${result.firstName}!`} tone="success">
                Tu tarjeta de {merchant.name} quedó creada. Muy pronto podrás guardarla en Google Wallet desde aquí; mientras tanto, da tu celular en caja para recibir tus sellos.
            </PublicMessage>
        );
    } else {
        action = <SignupForm code={data.code} merchant={merchant} onDone={setResult} />;
    }

    return (
        <PublicShell>
            <div className="flex flex-col items-center gap-2 text-center">
                <MerchantAvatar name={merchant.name} logoUrl={merchant.logoUrl} brandColor={merchant.brandColor} className="size-14 rounded-2xl text-lg" />
                <div className="text-sm font-semibold text-muted-foreground">{merchant.name}</div>
                <h1 className="font-display text-[26px] leading-tight font-extrabold">
                    Junta {program.stampsRequired} sellos y gana {lowerFirst(program.rewardDescription)}
                </h1>
            </div>
            <CardPreview merchant={merchant} values={program} filled={0} />
            {action}
            <CardDetailsPreview values={program} filled={0} />
        </PublicShell>
    );
}
