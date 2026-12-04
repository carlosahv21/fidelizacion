'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { CONSENT_UPDATED_AT, CONSENT_VERSION, buildPrivacyPolicy, formatColombianMobile } from '@rebono/shared';
import { LinkError, PublicLoading, PublicShell } from '@/components/registration/public-shell';
import { useRegistration } from '@/components/registration/use-registration';

// Política de tratamiento de datos del comercio (Ley 1581 de 2012), FID-18.
export default function PrivacyPage() {
    const { code } = useParams();
    const { loading, data, error } = useRegistration(code);

    if (loading) return <PublicShell><PublicLoading /></PublicShell>;
    if (error) return <PublicShell><LinkError error={error} /></PublicShell>;

    const { merchant } = data;
    const sections = buildPrivacyPolicy({ ...merchant, phone: merchant.phone ? formatColombianMobile(merchant.phone) : null });

    return (
        <PublicShell>
            <Link href={`/r/${data.code}`} className="flex items-center gap-1.5 text-sm font-semibold text-link">
                <ArrowLeft className="size-4" aria-hidden /> Volver al registro
            </Link>
            <article className="grid gap-5 rounded-2xl border bg-card px-5 py-6">
                <header>
                    <h1 className="font-display text-2xl leading-tight font-extrabold">Política de tratamiento de datos personales</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{merchant.name} · Ley 1581 de 2012</p>
                </header>
                {sections.map((section) => (
                    <section key={section.title} className="grid gap-1.5">
                        <h2 className="font-semibold">{section.title}</h2>
                        {section.paragraphs.map((p, i) => (
                            <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                                {p}
                            </p>
                        ))}
                    </section>
                ))}
                <p className="text-xs text-muted-foreground">
                    Versión {CONSENT_VERSION} · actualizada el {CONSENT_UPDATED_AT}
                </p>
            </article>
        </PublicShell>
    );
}
