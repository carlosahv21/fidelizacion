import Image from 'next/image';
import { Check } from 'lucide-react';
import { RebonoBrand } from '@/components/brand/rebono-brand';
import { Card, CardContent } from '@/components/ui/card';

const BENEFITS = [
    'Tu cliente guarda la tarjeta en su celular en 30 segundos',
    'Sellas desde el celular de caja, sin papel',
    'Ves quién vuelve y a quién le falta poco para su premio',
];

/**
 * Marco de /ingresar y /registro (dirección A · Lima).
 * Escritorio: panel navy de marca + formulario. Celular: solo el formulario con el logo arriba.
 */
export function AuthShell({ title, description, children, footer }) {
    return (
        <main className="grid min-h-dvh md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <aside className="relative hidden overflow-hidden bg-navy p-10 md:flex md:flex-col lg:p-14">
                <RebonoBrand size="lg" />

                <div className="relative z-10 mt-auto max-w-md">
                    <p className="font-display text-4xl leading-[1.05] font-extrabold text-white lg:text-5xl">
                        Tus clientes vuelven. <span className="text-primary">Tu negocio crece.</span>
                    </p>
                    <p className="mt-4 text-base text-navy-muted">
                        Tarjetas de sellos digitales en Google Wallet y Apple Wallet, sin apps ni papel.
                    </p>
                    <ul className="mt-8 grid gap-3">
                        {BENEFITS.map((benefit) => (
                            <li key={benefit} className="flex items-start gap-3 text-sm text-navy-muted">
                                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-navy">
                                    <Check className="size-3.5" strokeWidth={3} aria-hidden />
                                </span>
                                {benefit}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Anillos decorativos, como la tarjeta de recurrencia del mockup 1a */}
                <div aria-hidden className="absolute -top-16 -right-16 size-64 rounded-full border-[28px] border-accent opacity-50" />
                <div aria-hidden className="absolute top-40 -right-24 size-40 rounded-full border-[18px] border-primary opacity-20" />
            </aside>

            <section className="flex flex-col items-center justify-center px-4 py-10 md:px-10">
                <Image
                    src="/brand/rebono-lockup.png"
                    alt="Rebono, volver tiene premio"
                    width={720}
                    height={211}
                    priority
                    className="mb-8 h-auto w-52 md:hidden"
                />

                <div className="w-full max-w-sm">
                    <h1 className="font-display text-[28px] leading-[1.1] font-extrabold md:text-3xl">{title}</h1>
                    {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}

                    <Card className="mt-6">
                        <CardContent>{children}</CardContent>
                    </Card>

                    {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
                </div>
            </section>
        </main>
    );
}
