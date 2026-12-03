'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Campo con etiqueta y error en español, conectado a react-hook-form. */
export function FormField({ id, label, error, register, ...inputProps }) {
    const errorId = `${id}-error`;
    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <Input
                id={id}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                {...register(id)}
                {...inputProps}
            />
            {error && (
                <p id={errorId} className="text-sm text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}

/** Pasa los errores por campo que devuelve el API (400 VALIDATION_ERROR) al formulario. */
export function applyServerFieldErrors(err, setError) {
    if (!err?.fields) return false;
    Object.entries(err.fields).forEach(([name, message]) => setError(name, { type: 'server', message }));
    return true;
}
