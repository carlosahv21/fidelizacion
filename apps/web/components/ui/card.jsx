import { cn } from '@/lib/utils';

// Tarjeta de la dirección A: blanca, borde #E7E7EF y radio 16px.
function Card({ className, ...props }) {
    return (
        <div
            data-slot="card"
            className={cn('flex flex-col gap-5 rounded-2xl border bg-card py-5 text-card-foreground', className)}
            {...props}
        />
    );
}

function CardHeader({ className, ...props }) {
    return <div data-slot="card-header" className={cn('flex flex-col gap-1.5 px-5', className)} {...props} />;
}

function CardTitle({ className, ...props }) {
    return <h2 data-slot="card-title" className={cn('font-display text-lg leading-tight font-bold', className)} {...props} />;
}

function CardDescription({ className, ...props }) {
    return <p data-slot="card-description" className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

function CardContent({ className, ...props }) {
    return <div data-slot="card-content" className={cn('px-5', className)} {...props} />;
}

function CardFooter({ className, ...props }) {
    return <div data-slot="card-footer" className={cn('flex items-center px-5', className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
