'use client';

import { cn } from '@/lib/utils';

/** Interruptor accesible (role="switch"). */
function Switch({ checked, onCheckedChange, className, ...props }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onCheckedChange(!checked)}
            className={cn(
                'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors outline-none',
                'focus-visible:ring-[3px] focus-visible:ring-accent/30',
                checked ? 'bg-accent' : 'bg-muted-foreground/30',
                className
            )}
            {...props}
        >
            <span
                className={cn(
                    'inline-block size-5 rounded-full bg-white shadow transition-transform',
                    checked ? 'translate-x-[22px]' : 'translate-x-0.5'
                )}
            />
        </button>
    );
}

export { Switch };
