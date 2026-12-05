'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Minus, Plus, X } from 'lucide-react';
import { stampsLabel } from '@rebono/shared';
import { cardsApi } from '@/lib/api';
import { newIdempotencyKey } from '@/lib/ids';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

/** Cantidad con − y +. */
export function Stepper({ value, onChange, min, max, disabled }) {
    return (
        <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label="Menos" onClick={() => onChange(Math.max(min, value - 1))} disabled={disabled || value <= min}>
                <Minus aria-hidden />
            </Button>
            <span className="w-10 text-center text-xl font-bold" aria-live="polite">
                {value}
            </span>
            <Button type="button" variant="outline" size="icon" aria-label="Más" onClick={() => onChange(Math.min(max, value + 1))} disabled={disabled || value >= max}>
                <Plus aria-hidden />
            </Button>
        </div>
    );
}

/** Foto opcional del cartón: cámara del celular o archivo. */
export function PhotoPicker({ file, onChange, disabled }) {
    const input = useRef(null);
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!file) {
            setPreview(null);
            return undefined;
        }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    return (
        <div className="grid gap-2">
            <Label>Foto del cartón (opcional)</Label>
            {preview ? (
                <div className="relative justify-self-start">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt="Foto de la tarjeta de cartón" className="max-h-40 rounded-lg border object-contain" />
                    <button
                        type="button"
                        onClick={() => onChange(null)}
                        disabled={disabled}
                        aria-label="Quitar foto"
                        className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-navy text-white"
                    >
                        <X className="size-3.5" aria-hidden />
                    </button>
                </div>
            ) : (
                <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={disabled} className="justify-self-start">
                    <Camera aria-hidden /> Tomar o subir foto
                </Button>
            )}
            <input
                ref={input}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                    onChange(e.target.files?.[0] ?? null);
                    e.target.value = '';
                }}
            />
            <p className="text-xs text-muted-foreground">Sirve de respaldo si después hay dudas. Solo la ve tu equipo.</p>
        </div>
    );
}

/**
 * Pasar los sellos de la tarjeta de cartón (FID-26). `missing`: lo que le falta
 * para el premio (el máximo que se puede pasar). onDone(resultado) al guardar.
 */
export function MigrationDialog({ open, onOpenChange, cardId, customerName, missing, stampsRequired, currentStamps, origin, onDone }) {
    const [quantity, setQuantity] = useState(1);
    const [note, setNote] = useState('');
    const [photo, setPhoto] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const key = useRef(null);

    useEffect(() => {
        if (open) {
            setQuantity(1);
            setNote('');
            setPhoto(null);
            setError(null);
            key.current = newIdempotencyKey();
        }
    }, [open]);

    const save = async () => {
        if (saving) return;
        setSaving(true);
        setError(null);
        try {
            const res = await cardsApi.migrate(cardId, { quantity, note: note.trim() || undefined, photo, origin, idempotencyKey: key.current });
            onDone(res);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Pasar sellos de tarjeta física</DialogTitle>
                    <DialogDescription>
                        Cuenta los sellos del cartón de {customerName} y pásalos a su tarjeta digital. Se hace una sola vez.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4">
                    {error && <Alert variant="destructive">{error}</Alert>}
                    <div className="grid gap-2">
                        <Label>¿Cuántos sellos tiene el cartón?</Label>
                        <div className="flex flex-wrap items-center gap-3">
                            <Stepper value={quantity} onChange={setQuantity} min={1} max={missing} disabled={saving} />
                            <span className="text-xs text-muted-foreground">
                                Quedará con {currentStamps + quantity} de {stampsRequired}
                                {currentStamps + quantity >= stampsRequired && ' · ¡premio listo!'}
                            </span>
                        </div>
                    </div>
                    <PhotoPicker file={photo} onChange={setPhoto} disabled={saving} />
                    <div className="grid gap-2">
                        <Label htmlFor="migration-note">Nota (opcional)</Label>
                        <Textarea id="migration-note" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: cartón azul, firmado por Laura" />
                    </div>
                    <Button type="button" onClick={save} disabled={saving}>
                        {saving && <Loader2 className="animate-spin" aria-hidden />}
                        Pasar {stampsLabel(quantity)}
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">Después, marca o rompe el cartón para que no se use dos veces.</p>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** Corregir la migración (solo dueño): los sellos correctos que tenía el cartón. */
export function CorrectMigrationDialog({ open, onOpenChange, cardId, customerName, migration, maxStamps, onDone }) {
    const [quantity, setQuantity] = useState(0);
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (open && migration) {
            setQuantity(migration.quantity);
            setNote('');
            setError(null);
        }
    }, [open, migration]);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            onDone(await cardsApi.correctMigration(cardId, { quantity, note: note.trim() || undefined }));
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Corregir migración</DialogTitle>
                    <DialogDescription>
                        A {customerName} se le pasaron {stampsLabel(migration?.quantity ?? 0)} de su cartón. Pon los que realmente tenía: la diferencia queda como ajuste en Movimientos.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4">
                    {error && <Alert variant="destructive">{error}</Alert>}
                    <div className="grid gap-2">
                        <Label>Sellos correctos del cartón</Label>
                        <Stepper value={quantity} onChange={setQuantity} min={0} max={maxStamps} disabled={saving} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="correct-note">Nota (opcional)</Label>
                        <Textarea id="correct-note" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué pasó" />
                    </div>
                    <Button type="button" onClick={save} disabled={saving || quantity === migration?.quantity}>
                        {saving && <Loader2 className="animate-spin" aria-hidden />}
                        Guardar corrección
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
