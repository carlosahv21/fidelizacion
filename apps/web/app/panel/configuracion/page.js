'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ImageUp, Loader2, Trash2 } from 'lucide-react';
import { BRAND_COLOR_PRESETS, MERCHANT_CATEGORIES, ROLES, merchantProfileSchema } from '@rebono/shared';
import { merchantApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { readableTextOn, usePanelSession } from '@/lib/session-context';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { MerchantAvatar } from '@/components/panel/merchant-avatar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const toFormValues = (p) => ({
    name: p.name ?? '',
    category: p.category ?? '',
    phone: p.phone ?? '',
    address: p.address ?? '',
    city: p.city ?? 'Bogotá',
    instagram: p.instagram ?? '',
    brandColor: p.brandColor ?? '#6A4CE0',
    openingTime: p.openingTime ?? '',
    closingTime: p.closingTime ?? '',
});

// Perfil del establecimiento (FID-12). Solo el dueño entra aquí.
export default function BusinessProfilePage() {
    const { user, refreshSession } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;

    const [profile, setProfile] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [notice, setNotice] = useState(null); // { type: 'success' | 'warning' | 'error', text }
    const [logoBusy, setLogoBusy] = useState(false);
    const fileInput = useRef(null);

    const {
        register,
        handleSubmit,
        reset,
        setError,
        setValue,
        watch,
        formState: { errors, isSubmitting, isDirty },
    } = useForm({ resolver: zodResolver(merchantProfileSchema), defaultValues: toFormValues({}) });

    useEffect(() => {
        if (!isOwner) return;
        merchantApi
            .getProfile()
            .then((p) => {
                setProfile(p);
                reset(toFormValues(p));
            })
            .catch((err) => setLoadError(err.message));
    }, [isOwner, reset]);

    const brandColor = watch('brandColor');
    const businessName = watch('name');

    const onSubmit = async (values) => {
        setNotice(null);
        try {
            const { profile: saved, walletSync } = await merchantApi.updateProfile(values);
            setProfile(saved);
            reset(toFormValues(saved));
            await refreshSession();
            setNotice(
                walletSync === 'failed'
                    ? { type: 'warning', text: 'Cambios guardados. No se pudo actualizar Google Wallet; se intentará de nuevo la próxima vez que guardes.' }
                    : { type: 'success', text: 'Cambios guardados.' }
            );
        } catch (err) {
            if (!applyServerFieldErrors(err, setError)) setNotice({ type: 'error', text: err.message });
        }
    };

    const onLogoSelected = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setNotice(null);

        if (!LOGO_TYPES.includes(file.type)) {
            setNotice({ type: 'error', text: 'El logo debe ser una imagen PNG, JPG o WebP.' });
            return;
        }
        if (file.size > LOGO_MAX_BYTES) {
            setNotice({ type: 'error', text: 'El logo no puede pesar más de 2 MB.' });
            return;
        }

        setLogoBusy(true);
        try {
            const { profile: saved } = await merchantApi.uploadLogo(file);
            setProfile(saved);
            await refreshSession();
            setNotice({ type: 'success', text: 'Logo actualizado.' });
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setLogoBusy(false);
        }
    };

    const onLogoRemove = async () => {
        setNotice(null);
        setLogoBusy(true);
        try {
            const { profile: saved } = await merchantApi.deleteLogo();
            setProfile(saved);
            await refreshSession();
            setNotice({ type: 'success', text: 'Logo eliminado.' });
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setLogoBusy(false);
        }
    };

    if (!isOwner) {
        return (
            <Alert className="max-w-lg">Solo el dueño del comercio puede ver y editar el perfil del negocio.</Alert>
        );
    }

    if (loadError) return <Alert variant="destructive" className="max-w-lg">{loadError}</Alert>;

    if (!profile) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando perfil…
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Perfil del negocio</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Estos datos aparecen en tus tarjetas y en la página donde tus clientes se registran.
                </p>
            </div>

            {notice && (
                <Alert
                    variant={notice.type === 'error' ? 'destructive' : 'default'}
                    className={cn(
                        notice.type === 'success' && 'border-success/30 bg-success/5 text-success',
                        notice.type === 'warning' && 'border-amber-300 bg-amber-50 text-amber-900'
                    )}
                >
                    {notice.text}
                </Alert>
            )}

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>Datos del negocio</CardTitle>
                        <CardDescription>
                            Tu enlace de registro es <span className="font-semibold text-foreground">/r/{profile.slug}</span> y no
                            cambia aunque cambies el nombre.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <FormField id="name" label="Nombre del negocio" register={register} error={errors.name?.message} />

                        <div className="grid gap-2">
                            <Label htmlFor="category">Categoría</Label>
                            <Select id="category" aria-invalid={Boolean(errors.category)} {...register('category')}>
                                <option value="" disabled>
                                    Elige una categoría
                                </option>
                                {MERCHANT_CATEGORIES.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {c.label}
                                    </option>
                                ))}
                            </Select>
                            {errors.category && <p className="text-sm text-destructive">{errors.category.message}</p>}
                        </div>

                        <div className="grid items-start gap-4 sm:grid-cols-2">
                            <FormField
                                id="phone"
                                label="Teléfono o WhatsApp"
                                type="tel"
                                inputMode="tel"
                                placeholder="310 482 1234"
                                register={register}
                                error={errors.phone?.message}
                            />
                            <FormField id="city" label="Ciudad" register={register} error={errors.city?.message} />
                        </div>

                        <FormField
                            id="address"
                            label="Dirección"
                            placeholder="Cra. 7 # 45-10, Chapinero"
                            register={register}
                            error={errors.address?.message}
                        />

                        <FormField
                            id="instagram"
                            label="Instagram (opcional)"
                            placeholder="@tunegocio"
                            autoCapitalize="none"
                            register={register}
                            error={errors.instagram?.message}
                        />

                        <div className="grid gap-2">
                            <div className="grid grid-cols-2 gap-3">
                                <FormField id="openingTime" label="Abre (opcional)" type="time" register={register} error={errors.openingTime?.message} />
                                <FormField id="closingTime" label="Cierra (opcional)" type="time" register={register} error={errors.closingTime?.message} />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Con el horario te avisamos si alguien sella fuera de él (en Por revisar). Si lo dejas vacío, tomamos de 6:00 a. m. a 10:00 p. m.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <div className="grid gap-3.5">
                    <Card>
                        <CardHeader>
                            <CardTitle>Logo</CardTitle>
                            <CardDescription>PNG, JPG o WebP de hasta 2 MB. Se ajusta a un cuadrado sin recortarlo.</CardDescription>
                        </CardHeader>
                        <CardContent className="flex items-center gap-4">
                            <MerchantAvatar
                                name={businessName || profile.name}
                                logoUrl={profile.logoUrl}
                                brandColor={brandColor}
                                className="size-20 rounded-2xl border text-xl"
                            />
                            <div className="flex flex-col gap-2">
                                <input
                                    ref={fileInput}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={onLogoSelected}
                                />
                                <Button type="button" variant="outline" size="sm" disabled={logoBusy} onClick={() => fileInput.current?.click()}>
                                    {logoBusy ? <Loader2 className="animate-spin" aria-hidden /> : <ImageUp aria-hidden />}
                                    {profile.logoUrl ? 'Cambiar logo' : 'Subir logo'}
                                </Button>
                                {profile.logoUrl && (
                                    <Button type="button" variant="ghost" size="sm" disabled={logoBusy} onClick={onLogoRemove}>
                                        <Trash2 aria-hidden />
                                        Quitar
                                    </Button>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Color de marca</CardTitle>
                            <CardDescription>Se usa en tu panel y será el color inicial de tus tarjetas.</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <div className="grid grid-cols-8 gap-2" role="radiogroup" aria-label="Colores sugeridos">
                                {BRAND_COLOR_PRESETS.map((color) => {
                                    const selected = brandColor?.toUpperCase() === color;
                                    return (
                                        <button
                                            key={color}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            aria-label={color}
                                            onClick={() => setValue('brandColor', color, { shouldDirty: true, shouldValidate: true })}
                                            className={cn(
                                                'grid aspect-square place-items-center rounded-full ring-offset-2 transition',
                                                selected ? 'ring-2 ring-foreground' : 'hover:scale-105'
                                            )}
                                            style={{ backgroundColor: color, color: readableTextOn(color) }}
                                        >
                                            {selected && <Check className="size-4" strokeWidth={3} aria-hidden />}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="brandColor">Color propio</Label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        aria-label="Elegir color propio"
                                        value={/^#[0-9A-Fa-f]{6}$/.test(brandColor || '') ? brandColor : '#6A4CE0'}
                                        onChange={(e) =>
                                            setValue('brandColor', e.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })
                                        }
                                        className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-input bg-card p-1"
                                    />
                                    <Input
                                        id="brandColor"
                                        maxLength={7}
                                        autoCapitalize="characters"
                                        aria-invalid={Boolean(errors.brandColor)}
                                        {...register('brandColor')}
                                    />
                                </div>
                                {errors.brandColor && <p className="text-sm text-destructive">{errors.brandColor.message}</p>}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" size="lg" disabled={isSubmitting || !isDirty} className="w-full sm:w-auto">
                    {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                    Guardar cambios
                </Button>
            </div>
        </form>
    );
}
