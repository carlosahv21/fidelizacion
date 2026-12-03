import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Select nativo con el estilo de los campos (mejor experiencia en el celular). */
function Select({ className, children, ...props }) {
    return (
        <div className="relative">
            <select
                data-slot="select"
                className={cn(
                    'flex h-11 w-full appearance-none rounded-xl border border-input bg-card py-2 pr-10 pl-3.5 text-base text-foreground outline-none md:text-sm',
                    'focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20',
                    'aria-invalid:border-destructive aria-invalid:ring-destructive/15',
                    className
                )}
                {...props}
            >
                {children}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        </div>
    );
}

export { Select };
