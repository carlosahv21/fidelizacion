import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva('relative w-full rounded-lg border px-4 py-3 text-sm', {
    variants: {
        variant: {
            default: 'bg-card text-card-foreground',
            destructive: 'border-destructive/30 bg-destructive/5 text-destructive',
        },
    },
    defaultVariants: { variant: 'default' },
});

function Alert({ className, variant, ...props }) {
    return <div data-slot="alert" role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export { Alert };
