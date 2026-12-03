import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Marco común de /ingresar y /registro: logo arriba y la tarjeta del formulario. */
export function AuthShell({ title, description, children, footer }) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-secondary to-background px-4 py-10">
            <Image
                src="/brand/rebono-lockup.png"
                alt="Rebono, volver tiene premio"
                width={720}
                height={211}
                priority
                className="mb-8 h-auto w-56"
            />
            <Card className="w-full max-w-sm">
                <CardHeader>
                    <CardTitle>{title}</CardTitle>
                    {description && <CardDescription>{description}</CardDescription>}
                </CardHeader>
                <CardContent>{children}</CardContent>
            </Card>
            {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        </main>
    );
}
