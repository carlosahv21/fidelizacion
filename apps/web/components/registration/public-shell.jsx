import Image from 'next/image';
import { Loader2 } from 'lucide-react';

/** Marco de las páginas públicas del cliente (/r/<código>): móvil primero. */
export function PublicShell({ children }) {
    return (
        <main className="min-h-dvh bg-background px-4 py-8">
            <div className="mx-auto flex w-full max-w-md flex-col gap-5">
                {children}
                <div className="flex items-center justify-center gap-1.5 pt-2 text-xs text-muted-foreground">
                    <Image src="/brand/rebono-mark.png" alt="" width={176} height={160} className="h-auto w-5" />
                    Tarjetas digitales con <span className="font-semibold text-foreground">Rebono</span>
                </div>
            </div>
        </main>
    );
}

export function PublicLoading() {
    return (
        <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-accent" aria-label="Cargando" />
        </div>
    );
}

export function PublicMessage({ title, children, tone = 'default' }) {
    return (
        <div className={`grid gap-2 rounded-2xl border px-5 py-6 text-center ${tone === 'success' ? 'border-success/30 bg-success/5' : 'bg-card'}`}>
            <h1 className="font-display text-xl font-extrabold">{title}</h1>
            <div className="text-sm text-muted-foreground">{children}</div>
        </div>
    );
}

/** Mensaje para los errores de carga del enlace (404, 410 y demás). */
export function LinkError({ error }) {
    if (error?.code === 'LINK_INACTIVE') {
        return <PublicMessage title="Este enlace ya no está activo">Pide en el local el código QR actualizado.</PublicMessage>;
    }
    if (error?.status === 404) {
        return (
            <PublicMessage title="Este enlace no existe">
                Revisa que el enlace esté completo o escanea de nuevo el código del local.
            </PublicMessage>
        );
    }
    return <PublicMessage title="No pudimos cargar la página">{error?.message}</PublicMessage>;
}
