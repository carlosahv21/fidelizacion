import { cn } from '@/lib/utils';

// text-base (16px) en móvil evita que iOS haga zoom al enfocar el campo.
function Input({ className, type, ...props }) {
    return (
        <input
            type={type}
            data-slot="input"
            className={cn(
                'flex h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3.5 py-2 text-base text-foreground transition-[color,box-shadow] outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
                'focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20',
                'aria-invalid:border-destructive aria-invalid:ring-destructive/15',
                className
            )}
            {...props}
        />
    );
}

export { Input };
