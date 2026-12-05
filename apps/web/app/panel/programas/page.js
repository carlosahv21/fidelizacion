'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, Minus, Plus, Sparkles } from 'lucide-react';
import {
    BRAND_COLOR_PRESETS,
    CONDITIONS_MAX,
    DAILY_STAMPS_MAX,
    DAILY_STAMPS_MIN,
    DEFAULT_DAILY_STAMPS_PURCHASE,
    DEFAULT_REWARD_EXPIRY_DAYS,
    PROGRAM_TEMPLATES,
    REWARD_EXPIRY_MAX,
    REWARD_EXPIRY_MIN,
    ROLES,
    STAMPS_MAX,
    STAMPS_MIN,
    STAMP_ICONS,
    STAMP_MODES,
    STAMP_MODE_OPTIONS,
    defaultRulesFor,
    findTemplate,
    programSchema,
    suggestTemplate,
    INACTIVE_DAYS_DEFAULT,
    INACTIVE_DAYS_MAX,
    INACTIVE_DAYS_MIN,
    REACTIVATION_DEFAULTS,
    REACTIVATION_MESSAGE_MAX,
    renderReactivationMessage,
} from '@rebono/shared';
import { merchantApi, programsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { readableTextOn, usePanelSession } from '@/lib/session-context';
import { FormField, applyServerFieldErrors } from '@/components/auth/form-field';
import { CardDetailsPreview } from '@/components/program/card-details-preview';
import { CardPreview } from '@/components/program/card-preview';
import { StampBanner } from '@/components/program/stamp-banner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

const toFormValues = (p) => ({
    name: p.name,
    stampsRequired: p.stampsRequired,
    rewardDescription: p.rewardDescription,
    template: p.template,
    backgroundColor: p.backgroundColor,
    stampIcon: p.stampIcon,
    stampMode: p.stampMode,
    maxStampsPerDay: p.maxStampsPerDay,
    rewardExpiryDays: p.rewardExpiryDays ?? null,
    conditions: p.conditions ?? '',
    inactiveDays: p.inactiveDays ?? INACTIVE_DAYS_DEFAULT,
    reactivationEnabled: p.reactivationEnabled ?? true,
    reactivationMessage: p.reactivationMessage ?? '',
    reactivationMessageEmpty: p.reactivationMessageEmpty ?? '',
});

const fromTemplate = (tpl, brandColor) => ({
    name: tpl.defaultName,
    stampsRequired: tpl.defaultStamps,
    rewardDescription: tpl.defaultReward,
    template: tpl.id,
    backgroundColor: (brandColor || tpl.backgroundColor).toUpperCase(),
    stampIcon: tpl.stampIcon,
    ...defaultRulesFor(tpl.stampMode),
    rewardExpiryDays: DEFAULT_REWARD_EXPIRY_DAYS,
    conditions: '',
    inactiveDays: INACTIVE_DAYS_DEFAULT,
    reactivationEnabled: true,
    reactivationMessage: '',
    reactivationMessageEmpty: '',
});

function TemplateChooser({ suggestedId, onChoose }) {
    const ordered = [...PROGRAM_TEMPLATES].sort((a, b) => (a.id === suggestedId ? -1 : b.id === suggestedId ? 1 : 0));
    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Crea tu programa</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    Elige una plantilla para empezar. Después puedes cambiar el nombre, los sellos, el premio, las reglas y los colores.
                </p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                {ordered.map((tpl) => (
                    <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onChoose(tpl)}
                        className={cn(
                            'group overflow-hidden rounded-2xl border bg-card text-left transition hover:-translate-y-0.5 hover:shadow-lg',
                            tpl.id === suggestedId && 'ring-2 ring-primary'
                        )}
                    >
                        <StampBanner
                            template={tpl.id}
                            backgroundColor={tpl.backgroundColor}
                            stampIcon={tpl.stampIcon}
                            stampsRequired={tpl.defaultStamps}
                            filled={Math.ceil(tpl.defaultStamps / 3)}
                        />
                        <div className="flex items-center gap-2 px-4 py-3">
                            <div className="min-w-0 flex-1">
                                <div className="font-display font-bold">{tpl.label}</div>
                                <div className="truncate text-xs text-muted-foreground">
                                    {tpl.defaultStamps} sellos · {tpl.defaultReward}
                                </div>
                            </div>
                            {tpl.id === suggestedId && (
                                <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-navy">
                                    <Sparkles className="size-3" aria-hidden /> Sugerida
                                </span>
                            )}
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
}

function IconPath({ path, className }) {
    return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={path} />
        </svg>
    );
}

/** Botones − número + para enteros con límites. */
function Stepper({ id, value, min, max, onChange, register, label }) {
    return (
        <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label={`Menos ${label}`} onClick={() => onChange(value - 1)} disabled={value <= min}>
                <Minus aria-hidden />
            </Button>
            <Input id={id} type="number" inputMode="numeric" min={min} max={max} className="w-20 text-center" {...register(id, { valueAsNumber: true })} />
            <Button type="button" variant="outline" size="icon" aria-label={`Más ${label}`} onClick={() => onChange(value + 1)} disabled={value >= max}>
                <Plus aria-hidden />
            </Button>
            <span className="text-xs text-muted-foreground">
                Entre {min} y {max}
            </span>
        </div>
    );
}

/** Reglas de fidelización (FID-15): cómo se gana cada sello y cuándo vence el premio. */
/** Un recordatorio editable con su vista previa (FID-30). */
function MessageField({ id, label, register, value, placeholder, sample, errors }) {
    const length = (value || '').length;
    return (
        <div className="grid gap-2">
            <Label htmlFor={id} className="justify-between">
                {label}
                <span className={cn('text-xs font-normal', length > REACTIVATION_MESSAGE_MAX ? 'text-destructive' : 'text-muted-foreground')}>
                    {length}/{REACTIVATION_MESSAGE_MAX}
                </span>
            </Label>
            <Textarea id={id} rows={2} placeholder={placeholder} aria-invalid={Boolean(errors[id])} {...register(id)} />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Así le llega:</span> {sample}
            </p>
            {errors[id] && <p className="text-sm text-destructive">{errors[id].message}</p>}
        </div>
    );
}

/** Clientes inactivos y recordatorios de reactivación (FID-29 / FID-30). */
function InactiveCard({ values, register, setValue, errors, merchantName }) {
    const enabled = values.reactivationEnabled !== false;
    const total = Number(values.stampsRequired) || 10;
    const sampleFor = (stamps) =>
        renderReactivationMessage(
            { message: values.reactivationMessage, messageEmpty: values.reactivationMessageEmpty },
            { name: 'Laura', stamps, total, reward: values.rewardDescription || 'tu premio', business: merchantName || 'tu negocio' }
        );

    return (
        <Card>
            <CardHeader>
                <CardTitle>Clientes que dejan de venir</CardTitle>
                <CardDescription>Cuántos días sin venir cuentan y qué recordatorio le llega a su Wallet. Vuelve a estar activo con su próximo sello.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                <div className="grid gap-2">
                    <Label htmlFor="inactiveDays">Cuenta como "sin venir" después de</Label>
                    <div className="flex items-center gap-2">
                        <Input
                            id="inactiveDays"
                            type="number"
                            inputMode="numeric"
                            min={INACTIVE_DAYS_MIN}
                            max={INACTIVE_DAYS_MAX}
                            className="w-24"
                            aria-invalid={Boolean(errors.inactiveDays)}
                            {...register('inactiveDays')}
                        />
                        <span className="text-sm text-muted-foreground">días sin venir</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Entre {INACTIVE_DAYS_MIN} y {INACTIVE_DAYS_MAX} días. Un café suele usar 21; una barbería, 45.
                    </p>
                    {errors.inactiveDays && <p className="text-sm text-destructive">{errors.inactiveDays.message}</p>}
                </div>

                <label className="flex items-start justify-between gap-3">
                    <span>
                        <span className="text-sm font-medium">Enviar recordatorios automáticos</span>
                        <span className="block text-xs text-muted-foreground">
                            Al cumplir esos días y, si no vuelve, otra vez al doble. Solo de 9 a. m. a 7 p. m. La pantalla de bloqueo la escribe Google; el texto completo se ve en la tarjeta.
                        </span>
                    </span>
                    <Switch
                        checked={enabled}
                        onCheckedChange={(next) => setValue('reactivationEnabled', next, { shouldDirty: true })}
                        aria-label="Enviar recordatorios automáticos"
                    />
                </label>

                <MessageField
                    id="reactivationMessage"
                    label="Si tiene sellos"
                    register={register}
                    value={values.reactivationMessage}
                    placeholder={REACTIVATION_DEFAULTS.withStamps}
                    sample={sampleFor(Math.max(1, Math.floor(total * 0.6)))}
                    errors={errors}
                />
                <MessageField
                    id="reactivationMessageEmpty"
                    label="Si todavía no tiene sellos"
                    register={register}
                    value={values.reactivationMessageEmpty}
                    placeholder={REACTIVATION_DEFAULTS.noStamps}
                    sample={sampleFor(0)}
                    errors={errors}
                />
                <p className="text-xs text-muted-foreground">
                    Puedes usar {'{nombre}'}, {'{sellos}'}, {'{total}'}, {'{faltan}'}, {'{premio}'} y {'{negocio}'}. Si lo dejas vacío, se usa el texto de ejemplo.
                </p>
            </CardContent>
        </Card>
    );
}

function RulesCard({ values, register, setValue, errors }) {
    const required = Number(values.stampsRequired) || STAMPS_MIN;
    // El máximo diario nunca pasa de los sellos que pide el premio.
    const perDayMax = Math.min(DAILY_STAMPS_MAX, required);
    const isPurchase = values.stampMode === STAMP_MODES.PURCHASE;
    const perDay = Number(values.maxStampsPerDay) || DAILY_STAMPS_MIN;
    const hasExpiry = values.rewardExpiryDays !== null && values.rewardExpiryDays !== undefined;
    const conditionsLength = (values.conditions || '').length;

    const setMode = (mode) => {
        setValue('stampMode', mode, { shouldDirty: true });
        const { maxStampsPerDay } = defaultRulesFor(mode);
        if (mode === STAMP_MODES.VISIT || perDay <= 1) {
            setValue('maxStampsPerDay', Math.min(maxStampsPerDay, required), { shouldDirty: true, shouldValidate: true });
        }
    };
    const setPerDay = (n) =>
        setValue('maxStampsPerDay', Math.min(perDayMax, Math.max(DAILY_STAMPS_MIN, n)), { shouldDirty: true, shouldValidate: true });

    return (
        <Card>
            <CardHeader>
                <CardTitle>Reglas</CardTitle>
                <CardDescription>Cómo gana sellos el cliente y cuánto tiempo tiene para reclamar el premio.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                <div className="grid gap-2">
                    <Label>Cómo se dan los sellos</Label>
                    <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
                        {STAMP_MODE_OPTIONS.map((option) => {
                            const selected = values.stampMode === option.id;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => setMode(option.id)}
                                    className={cn(
                                        'rounded-xl border px-3.5 py-3 text-left transition',
                                        selected ? 'border-navy bg-navy text-white' : 'bg-card hover:bg-muted'
                                    )}
                                >
                                    <div className="font-semibold">{option.label}</div>
                                    <div className={cn('mt-0.5 text-xs', selected ? 'text-white/75' : 'text-muted-foreground')}>{option.description}</div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {isPurchase ? (
                    <div className="grid gap-2">
                        <Label htmlFor="maxStampsPerDay">Máximo de sellos por día</Label>
                        <Stepper id="maxStampsPerDay" label="sellos por día" value={perDay} min={DAILY_STAMPS_MIN} max={perDayMax} onChange={setPerDay} register={register} />
                        <p className="text-xs text-muted-foreground">Por cliente. Evita que se den sellos de más por error.</p>
                        {errors.maxStampsPerDay && <p className="text-sm text-destructive">{errors.maxStampsPerDay.message}</p>}
                    </div>
                ) : (
                    <p className="text-xs text-muted-foreground">Por visita, cada cliente recibe como máximo 1 sello al día.</p>
                )}

                <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-3">
                        <Label htmlFor="expiry-switch">El premio tiene plazo para reclamarse</Label>
                        <Switch
                            id="expiry-switch"
                            checked={hasExpiry}
                            onCheckedChange={(on) =>
                                setValue('rewardExpiryDays', on ? DEFAULT_REWARD_EXPIRY_DAYS : null, { shouldDirty: true, shouldValidate: true })
                            }
                        />
                    </div>
                    {hasExpiry ? (
                        <>
                            <div className="flex items-center gap-2">
                                <Input
                                    id="rewardExpiryDays"
                                    type="number"
                                    inputMode="numeric"
                                    min={REWARD_EXPIRY_MIN}
                                    max={REWARD_EXPIRY_MAX}
                                    aria-label="Días para reclamar el premio"
                                    className="w-24 text-center"
                                    {...register('rewardExpiryDays', { valueAsNumber: true })}
                                />
                                <span className="text-sm">días después de completar la tarjeta</span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Le avisamos al cliente cuando completa la tarjeta y unos días antes de que venza. Si no lo reclama, los sellos vuelven a 0.
                            </p>
                        </>
                    ) : (
                        <p className="text-xs text-muted-foreground">El premio no vence: el cliente lo reclama cuando quiera.</p>
                    )}
                    {errors.rewardExpiryDays && <p className="text-sm text-destructive">{errors.rewardExpiryDays.message}</p>}
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="conditions" className="justify-between">
                        Condiciones (opcional)
                        <span className={cn('text-xs font-normal', conditionsLength > CONDITIONS_MAX ? 'text-destructive' : 'text-muted-foreground')}>
                            {conditionsLength}/{CONDITIONS_MAX}
                        </span>
                    </Label>
                    <Textarea
                        id="conditions"
                        rows={3}
                        placeholder="Ej: Válido en compras desde $10.000. No acumulable con otras promociones."
                        aria-invalid={Boolean(errors.conditions)}
                        {...register('conditions')}
                    />
                    <p className="text-xs text-muted-foreground">El cliente las ve en el detalle de su tarjeta. Tu equipo las aplica al dar el sello.</p>
                    {errors.conditions && <p className="text-sm text-destructive">{errors.conditions.message}</p>}
                </div>
            </CardContent>
        </Card>
    );
}

function ProgramEditor({ merchant, profile, program, initialValues, onSaved, onCancel }) {
    const [notice, setNotice] = useState(null);
    const [filled, setFilled] = useState(Math.min(3, initialValues.stampsRequired));

    const { register, handleSubmit, setValue, setError, watch, reset, formState: { errors, isSubmitting, isDirty } } = useForm({
        resolver: zodResolver(programSchema),
        defaultValues: initialValues,
    });

    const values = watch();
    const required = Number(values.stampsRequired) || STAMPS_MIN;
    const tpl = findTemplate(values.template);

    const colorOptions = useMemo(
        () => [...new Set([profile.brandColor, tpl.backgroundColor, ...BRAND_COLOR_PRESETS].filter(Boolean).map((c) => c.toUpperCase()))].slice(0, 9),
        [profile.brandColor, tpl.backgroundColor]
    );

    const setStamps = (n) => {
        const next = Math.min(STAMPS_MAX, Math.max(STAMPS_MIN, n));
        setValue('stampsRequired', next, { shouldDirty: true, shouldValidate: true });
        setFilled((f) => Math.min(f, next));
        if (Number(values.maxStampsPerDay) > next) {
            setValue('maxStampsPerDay', next, { shouldDirty: true, shouldValidate: true });
        }
    };

    const onSubmit = async (data) => {
        setNotice(null);
        try {
            if (program) {
                const { program: saved, walletSync } = await programsApi.update(program.id, data);
                reset(toFormValues(saved));
                onSaved(saved);
                setNotice(
                    walletSync === 'failed'
                        ? { type: 'warning', text: 'Programa guardado. Algunas tarjetas no se pudieron actualizar en Google Wallet todavía; se reintentará solo en unos minutos.' }
                        : { type: 'success', text: walletSync === 'ok' ? 'Programa guardado. Las tarjetas en Google Wallet se actualizaron.' : 'Programa guardado.' }
                );
            } else {
                const saved = await programsApi.create(data);
                reset(toFormValues(saved));
                onSaved(saved);
                setNotice({ type: 'success', text: 'Programa creado.' });
            }
        } catch (err) {
            if (err.code === 'STAMPS_BELOW_CUSTOMERS' || err.code === 'REWARDS_PENDING') setError('stampsRequired', { type: 'server', message: err.message });
            else if (!applyServerFieldErrors(err, setError)) setNotice({ type: 'error', text: err.message });
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-[18px]">
            <div className="flex flex-wrap items-end gap-4">
                <div className="flex-1">
                    <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">
                        {program ? 'Tu programa' : 'Nuevo programa'}
                    </h1>
                    <p className="mt-1.5 text-sm text-muted-foreground">Así verán tus clientes la tarjeta en su celular.</p>
                </div>
                {!program && (
                    <Button type="button" variant="outline" onClick={onCancel}>
                        Cambiar plantilla
                    </Button>
                )}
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

            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <div className="grid gap-3.5">
                    <Card>
                        <CardHeader>
                            <CardTitle>El programa</CardTitle>
                            <CardDescription>Qué gana el cliente y cuántas visitas necesita.</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <FormField id="name" label="Nombre del programa" register={register} error={errors.name?.message} />

                            <div className="grid gap-2">
                                <Label htmlFor="stampsRequired">Sellos para el premio</Label>
                                <div className="flex items-center gap-2">
                                    <Button type="button" variant="outline" size="icon" aria-label="Menos sellos" onClick={() => setStamps(required - 1)} disabled={required <= STAMPS_MIN}>
                                        <Minus aria-hidden />
                                    </Button>
                                    <Input id="stampsRequired" type="number" inputMode="numeric" min={STAMPS_MIN} max={STAMPS_MAX} className="w-20 text-center" {...register('stampsRequired', { valueAsNumber: true })} />
                                    <Button type="button" variant="outline" size="icon" aria-label="Más sellos" onClick={() => setStamps(required + 1)} disabled={required >= STAMPS_MAX}>
                                        <Plus aria-hidden />
                                    </Button>
                                    <span className="text-xs text-muted-foreground">
                                        Entre {STAMPS_MIN} y {STAMPS_MAX}
                                    </span>
                                </div>
                                {errors.stampsRequired && <p className="text-sm text-destructive">{errors.stampsRequired.message}</p>}
                            </div>

                            <FormField id="rewardDescription" label="Premio" placeholder="Ej: Un café gratis" register={register} error={errors.rewardDescription?.message} />
                        </CardContent>
                    </Card>

                    <RulesCard values={values} register={register} setValue={setValue} errors={errors} />
                    <InactiveCard values={values} register={register} setValue={setValue} errors={errors} merchantName={merchant?.name} />

                    <Card>
                        <CardHeader>
                            <CardTitle>Diseño</CardTitle>
                            <CardDescription>Plantilla, color de la tarjeta e ícono de los sellos.</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5">
                            <div className="grid gap-2">
                                <Label>Plantilla</Label>
                                <div className="flex flex-wrap gap-2">
                                    {PROGRAM_TEMPLATES.map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => {
                                                setValue('template', t.id, { shouldDirty: true });
                                                setValue('stampIcon', t.stampIcon, { shouldDirty: true });
                                                // Cada plantilla sugiere cómo se dan los sellos (FID-15).
                                                const rules = defaultRulesFor(t.stampMode);
                                                setValue('stampMode', rules.stampMode, { shouldDirty: true });
                                                setValue('maxStampsPerDay', Math.min(rules.maxStampsPerDay, required), { shouldDirty: true, shouldValidate: true });
                                            }}
                                            className={cn(
                                                'rounded-full border px-3 py-1.5 text-sm font-medium transition',
                                                values.template === t.id ? 'border-navy bg-navy text-white' : 'bg-card hover:bg-muted'
                                            )}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid gap-2">
                                <Label>Color de la tarjeta</Label>
                                <div className="flex flex-wrap items-center gap-2">
                                    {colorOptions.map((color) => {
                                        const selected = values.backgroundColor?.toUpperCase() === color;
                                        return (
                                            <button
                                                key={color}
                                                type="button"
                                                aria-label={color}
                                                aria-pressed={selected}
                                                onClick={() => setValue('backgroundColor', color, { shouldDirty: true, shouldValidate: true })}
                                                className={cn('grid size-9 place-items-center rounded-full ring-offset-2 transition', selected ? 'ring-2 ring-foreground' : 'hover:scale-105')}
                                                style={{ backgroundColor: color, color: readableTextOn(color) }}
                                            >
                                                {selected && <Check className="size-4" strokeWidth={3} aria-hidden />}
                                            </button>
                                        );
                                    })}
                                    <input
                                        type="color"
                                        aria-label="Color propio"
                                        value={/^#[0-9A-Fa-f]{6}$/.test(values.backgroundColor || '') ? values.backgroundColor : '#6A4CE0'}
                                        onChange={(e) => setValue('backgroundColor', e.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })}
                                        className="h-9 w-12 cursor-pointer rounded-lg border border-input bg-card p-0.5"
                                    />
                                </div>
                                {errors.backgroundColor && <p className="text-sm text-destructive">{errors.backgroundColor.message}</p>}
                            </div>

                            <div className="grid gap-2">
                                <Label>Ícono del sello</Label>
                                <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                                    {STAMP_ICONS.map((icon) => {
                                        const selected = values.stampIcon === icon.id;
                                        return (
                                            <button
                                                key={icon.id}
                                                type="button"
                                                title={icon.label}
                                                aria-label={icon.label}
                                                aria-pressed={selected}
                                                onClick={() => setValue('stampIcon', icon.id, { shouldDirty: true })}
                                                className={cn(
                                                    'grid aspect-square place-items-center rounded-xl border transition',
                                                    selected ? 'border-navy bg-navy text-primary' : 'bg-card hover:bg-muted'
                                                )}
                                            >
                                                <IconPath path={icon.path} className="size-6" />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* En el celular la vista previa va primero: es lo que el dueño quiere ver. */}
                <div className="order-first grid gap-3 lg:sticky lg:top-6 lg:order-none">
                    <CardPreview merchant={merchant} values={values} filled={filled} />
                    <div className="mx-auto grid w-full max-w-[360px] gap-1.5 rounded-xl border bg-card px-4 py-3">
                        <Label htmlFor="simulate" className="justify-between">
                            Simular sellos <span className="text-muted-foreground">{Math.min(filled, required)} de {required}</span>
                        </Label>
                        <input id="simulate" type="range" min={0} max={required} value={Math.min(filled, required)} onChange={(e) => setFilled(Number(e.target.value))} className="accent-[#6A4CE0]" />
                    </div>
                    <CardDetailsPreview values={values} filled={Math.min(filled, required)} />
                </div>
            </div>

            {/* Barra fija abajo: el botón de guardar siempre a la vista, aunque el formulario sea largo. */}
            <div className="sticky bottom-0 z-20 -mx-4 -mb-6 flex items-center justify-end gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-[30px] md:-mb-[26px] md:px-[30px]">
                {program && (
                    <span className="mr-auto text-sm text-muted-foreground" aria-live="polite">
                        {isDirty ? 'Tienes cambios sin guardar' : 'Todo guardado'}
                    </span>
                )}
                <Button type="submit" size="lg" disabled={isSubmitting || (program && !isDirty)} className={cn(!program && 'w-full sm:w-auto')}>
                    {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                    {program ? 'Guardar cambios' : 'Crear programa'}
                </Button>
            </div>
        </form>
    );
}

function ReadOnlyProgram({ merchant, program }) {
    const [filled, setFilled] = useState(Math.min(3, program.stampsRequired));
    return (
        <div className="flex flex-col gap-[18px]">
            <div>
                <h1 className="font-display text-[26px] leading-[1.1] font-extrabold md:text-[30px]">Programa activo</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">Solo el dueño puede modificarlo.</p>
            </div>
            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="grid gap-3.5">
                    <Card>
                        <CardHeader>
                            <CardTitle>{program.name}</CardTitle>
                            <CardDescription>
                                {program.stampsRequired} sellos · Premio: {program.rewardDescription}
                            </CardDescription>
                        </CardHeader>
                    </Card>
                    <CardDetailsPreview values={program} filled={filled} />
                </div>
                <div className="grid gap-3">
                    <CardPreview merchant={merchant} values={program} filled={filled} />
                    <input aria-label="Simular sellos" type="range" min={0} max={program.stampsRequired} value={filled} onChange={(e) => setFilled(Number(e.target.value))} className="mx-auto w-full max-w-[360px] accent-[#6A4CE0]" />
                </div>
            </div>
        </div>
    );
}

// Programas (FID-14): un programa activo por comercio. Dueño edita; empleado solo ve.
export default function ProgramsPage() {
    const { user, merchant } = usePanelSession();
    const isOwner = user.role === ROLES.OWNER;

    const [state, setState] = useState({ loading: true, error: null, program: null, profile: null });
    const [draft, setDraft] = useState(null); // valores iniciales al elegir plantilla

    useEffect(() => {
        Promise.all([programsApi.getActive(), merchantApi.getProfile()])
            .then(([program, profile]) => setState({ loading: false, error: null, program, profile }))
            .catch((err) => setState({ loading: false, error: err.message, program: null, profile: null }));
    }, []);

    if (state.loading) {
        return (
            <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-accent" aria-hidden /> Cargando programa…
            </div>
        );
    }
    if (state.error) return <Alert variant="destructive" className="max-w-lg">{state.error}</Alert>;

    const { program, profile } = state;

    if (!isOwner) {
        return program ? (
            <ReadOnlyProgram merchant={merchant} program={program} />
        ) : (
            <Alert className="max-w-lg">Tu comercio aún no tiene un programa. El dueño puede crearlo desde aquí.</Alert>
        );
    }

    const onSaved = (saved) => {
        setState((s) => ({ ...s, program: saved }));
        setDraft(null);
    };

    if (program) {
        return <ProgramEditor key={program.id} merchant={merchant} profile={profile} program={program} initialValues={toFormValues(program)} onSaved={onSaved} />;
    }

    if (draft) {
        return <ProgramEditor key={draft.template} merchant={merchant} profile={profile} program={null} initialValues={draft} onSaved={onSaved} onCancel={() => setDraft(null)} />;
    }

    return <TemplateChooser suggestedId={suggestTemplate(profile.category).id} onChoose={(tpl) => setDraft(fromTemplate(tpl, profile.brandColor))} />;
}
