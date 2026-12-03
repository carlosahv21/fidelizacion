import { Loader2 } from 'lucide-react';

export function FullScreenLoader({ label = 'Cargando…' }) {
    return (
        <main className="flex min-h-dvh items-center justify-center bg-background">
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
                <span>{label}</span>
            </div>
        </main>
    );
}
