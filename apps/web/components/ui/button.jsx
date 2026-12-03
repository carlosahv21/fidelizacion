import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-50 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
    {
        variants: {
            variant: {
                // Lima con texto navy: la acción principal de la dirección A.
                default: 'bg-primary font-bold text-primary-foreground hover:brightness-95',
                navy: 'bg-navy text-navy-foreground hover:bg-navy/90',
                outline: 'border border-input bg-card text-foreground hover:bg-muted',
                ghost: 'text-foreground hover:bg-muted',
                'ghost-navy': 'text-navy-muted hover:bg-white/5 hover:text-white',
                link: 'text-link underline-offset-4 hover:text-link-hover hover:underline',
            },
            size: {
                default: 'h-11 px-[18px]',
                sm: 'h-9 rounded-lg px-3',
                lg: 'h-12 px-6 text-base',
                icon: 'size-10 rounded-xl',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    }
);

function Button({ className, variant, size, asChild = false, ...props }) {
    const Comp = asChild ? Slot : 'button';
    return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
