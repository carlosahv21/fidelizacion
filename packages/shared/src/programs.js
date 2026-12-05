// Programas de fidelización (FID-14): plantillas, íconos de sello, validación y
// el banner con los sellos dibujados. La web usa el SVG para la vista previa y
// el backend lo convierte a PNG para Google Wallet: se ven exactamente igual.
import { z } from 'zod';

export const STAMPS_MIN = 2;
export const STAMPS_MAX = 20;

// Íconos propios (24×24, trazo). Sin imágenes de terceros.
export const STAMP_ICONS = Object.freeze([
    { id: 'taza', label: 'Taza', path: 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 10h1.5a2.5 2.5 0 0 1 0 5H16 M8 3v3 M12 3v3' },
    { id: 'tijera', label: 'Tijera', path: 'M3 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M8.5 8.5L20 20 M8.5 15.5L20 4' },
    { id: 'unas', stampMode: 'visit', label: 'Uñas', path: 'M10 3h4v4h-4z M7 7h10v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z M10 12h4' },
    { id: 'pan', label: 'Pan', path: 'M4 12a4 4 0 0 1 2-7h12a4 4 0 0 1 2 7v7H4z M9 11v4 M15 11v4' },
    { id: 'plato', label: 'Plato', path: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0' },
    { id: 'estrella', label: 'Estrella', path: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' },
    { id: 'corazon', label: 'Corazón', path: 'M12 20s-7.5-4.6-9.2-9.4A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9.2 4c-1.7 4.8-9.2 9.4-9.2 9.4z' },
    { id: 'check', label: 'Check', path: 'M5 12.5l4.5 4.5L19 7.5' },
]);

export const STAMP_ICON_IDS = STAMP_ICONS.map((i) => i.id);

// Plantillas por tipo de negocio. pattern = textura de fondo del banner.
export const PROGRAM_TEMPLATES = Object.freeze([
    { id: 'cafeteria', stampMode: 'purchase', label: 'Cafetería', backgroundColor: '#4A2C1D', stampIcon: 'taza', pattern: 'dots', defaultName: 'Tarjeta cafetera', defaultReward: 'Un café gratis', defaultStamps: 10 },
    { id: 'restaurante', stampMode: 'purchase', label: 'Restaurante', backgroundColor: '#9A2E1C', stampIcon: 'plato', pattern: 'stripes', defaultName: 'Cliente frecuente', defaultReward: 'Un almuerzo gratis', defaultStamps: 8 },
    { id: 'panaderia', stampMode: 'purchase', label: 'Panadería', backgroundColor: '#A0621A', stampIcon: 'pan', pattern: 'waves', defaultName: 'Club del pan', defaultReward: 'Un pan gratis', defaultStamps: 10 },
    { id: 'barberia', stampMode: 'visit', label: 'Barbería', backgroundColor: '#16173D', stampIcon: 'tijera', pattern: 'diagonal', defaultName: 'Corte fiel', defaultReward: 'Un corte gratis', defaultStamps: 6 },
    { id: 'unas', label: 'Uñas y peluquería', backgroundColor: '#C2185B', stampIcon: 'unas', pattern: 'circles', defaultName: 'Manos felices', defaultReward: 'Un manicure gratis', defaultStamps: 6 },
    { id: 'generica', stampMode: 'visit', label: 'Genérica', backgroundColor: '#6A4CE0', stampIcon: 'estrella', pattern: 'grid', defaultName: 'Tarjeta de sellos', defaultReward: 'Un premio sorpresa', defaultStamps: 10 },
]);

// ── Reglas de fidelización (FID-15) ──────────────────────────────────

/** Zona horaria del negocio: el "día" del límite diario y las fechas que ve el cliente. */
export const APP_TIMEZONE = 'America/Bogota';

export const STAMP_MODES = Object.freeze({
    VISIT: 'visit', // 1 sello por visita, sin importar cuánto compre
    PURCHASE: 'purchase', // 1 sello por cada producto o compra
});

export const STAMP_MODE_OPTIONS = Object.freeze([
    { id: STAMP_MODES.VISIT, label: 'Por visita', description: '1 sello cada vez que viene, sin importar cuánto compre.' },
    { id: STAMP_MODES.PURCHASE, label: 'Por compra', description: '1 sello por cada producto o compra.' },
]);

export const DAILY_STAMPS_MIN = 1;
export const DAILY_STAMPS_MAX = 20;
export const DEFAULT_DAILY_STAMPS_PURCHASE = 5;
export const REWARD_EXPIRY_MIN = 1;
export const REWARD_EXPIRY_MAX = 365;
export const DEFAULT_REWARD_EXPIRY_DAYS = 30;
export const CONDITIONS_MAX = 300;
/** Días antes del vencimiento en que se recuerda al cliente su premio. */
export const REWARD_REMINDER_DAYS = 3;

/** Reglas por defecto de un modo: por visita siempre es 1 sello al día. */
export const defaultRulesFor = (stampMode) => ({
    stampMode,
    maxStampsPerDay: stampMode === STAMP_MODES.PURCHASE ? DEFAULT_DAILY_STAMPS_PURCHASE : 1,
});

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
});

/** Fecha corta en hora de Colombia: 03/12/2026. */
export const formatShortDate = (value) => dateFormatter.format(new Date(value));

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const stampsLabel = (n) => plural(n, 'sello', 'sellos');

/**
 * Texto de "Condiciones" que ve el cliente en el detalle del pase y el dueño
 * en la vista previa. Lo arma Rebono a partir de las reglas + el texto libre.
 */
export function describeProgramRules({ stampMode, maxStampsPerDay, rewardExpiryDays, conditions }) {
    const lines = [];
    if (stampMode === STAMP_MODES.PURCHASE) {
        lines.push(`1 sello por cada compra, máximo ${stampsLabel(Number(maxStampsPerDay) || 1)} al día.`);
    } else {
        lines.push('1 sello por visita, sin importar cuánto compres. Máximo 1 sello al día.');
    }
    if (rewardExpiryDays) {
        lines.push(`Al completar la tarjeta tienes ${plural(Number(rewardExpiryDays), 'día', 'días')} para reclamar el premio; si no, los sellos vuelven a 0.`);
    }
    const extra = (conditions || '').trim();
    if (extra) lines.push(extra);
    return lines;
}

export const PROGRAM_TEMPLATE_IDS = PROGRAM_TEMPLATES.map((t) => t.id);

const CATEGORY_TO_TEMPLATE = {
    cafeteria: 'cafeteria',
    restaurante: 'restaurante',
    panaderia: 'panaderia',
    barberia: 'barberia',
    salon_unas: 'unas',
    peluqueria: 'unas',
};

/** Plantilla sugerida según la categoría del comercio (FID-12). */
export function suggestTemplate(category) {
    const id = CATEGORY_TO_TEMPLATE[category] ?? 'generica';
    return PROGRAM_TEMPLATES.find((t) => t.id === id);
}

export const findTemplate = (id) => PROGRAM_TEMPLATES.find((t) => t.id === id) ?? PROGRAM_TEMPLATES.at(-1);
export const findStampIcon = (id) => STAMP_ICONS.find((i) => i.id === id) ?? STAMP_ICONS[5];

// ── Clientes inactivos y recordatorios (FID-29 / FID-30) ──────────────

export const INACTIVE_DAYS_DEFAULT = 30;
export const INACTIVE_DAYS_MIN = 7;
export const INACTIVE_DAYS_MAX = 180;
export const REACTIVATION_MESSAGE_MAX = 300;
/** Días para considerar "recuperado" a quien vuelve después de un recordatorio. */
export const RECOVERY_WINDOW_DAYS = 14;

export const REACTIVATION_DEFAULTS = Object.freeze({
    withStamps: '¡Te extrañamos, {nombre}! Tienes {sellos} de {total} sellos: te faltan {faltan} para {premio}.',
    noStamps: '¡Hola, {nombre}! Tu tarjeta en {negocio} te espera: con tu próxima visita empiezas a sumar para {premio}.',
});

export const REACTIVATION_VARIABLES = ['nombre', 'sellos', 'total', 'faltan', 'premio', 'negocio'];

/** Arma el recordatorio con los datos del cliente. Sin sellos usa el segundo texto. */
export function renderReactivationMessage({ message, messageEmpty }, { name, stamps, total, reward, business }) {
    const template = stamps > 0 ? message || REACTIVATION_DEFAULTS.withStamps : messageEmpty || REACTIVATION_DEFAULTS.noStamps;
    const values = {
        nombre: (name || '').trim().split(/\s+/)[0] || 'cliente',
        sellos: String(stamps),
        total: String(total),
        faltan: String(Math.max(0, total - stamps)),
        premio: reward,
        negocio: business,
    };
    return template.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}

const reactivationText = z
    .string()
    .trim()
    .max(REACTIVATION_MESSAGE_MAX, `El mensaje puede tener hasta ${REACTIVATION_MESSAGE_MAX} caracteres`)
    .nullish()
    .transform((v) => v || null);

export const programSchema = z.object({
    name: z
        .string({ error: 'Ingresa el nombre del programa' })
        .trim()
        .min(1, 'Ingresa el nombre del programa')
        .min(2, 'El nombre debe tener al menos 2 caracteres')
        .max(60, 'El nombre es demasiado largo'),
    stampsRequired: z.coerce
        .number({ error: 'Indica cuántos sellos se necesitan' })
        .int('Los sellos deben ser un número entero')
        .min(STAMPS_MIN, `Mínimo ${STAMPS_MIN} sellos`)
        .max(STAMPS_MAX, `Máximo ${STAMPS_MAX} sellos`),
    rewardDescription: z
        .string({ error: 'Describe el premio' })
        .trim()
        .min(1, 'Describe el premio')
        .min(3, 'Describe el premio con al menos 3 caracteres')
        .max(120, 'La descripción del premio es demasiado larga'),
    template: z.enum(PROGRAM_TEMPLATE_IDS, { error: 'Elige una plantilla' }),
    backgroundColor: z
        .string({ error: 'Elige un color' })
        .trim()
        .regex(/^#[0-9A-Fa-f]{6}$/, 'El color debe tener el formato #RRGGBB')
        .transform((v) => v.toUpperCase()),
    stampIcon: z.enum(STAMP_ICON_IDS, { error: 'Elige un ícono de sello' }),
    // FID-15: si no llegan (clientes del API anteriores), valen las reglas por visita.
    stampMode: z.enum(Object.values(STAMP_MODES), { error: 'Elige cómo se dan los sellos' }).default(STAMP_MODES.VISIT),
    maxStampsPerDay: z.coerce
        .number({ error: 'Indica el máximo de sellos por día' })
        .int('Debe ser un número entero')
        .min(DAILY_STAMPS_MIN, `Mínimo ${DAILY_STAMPS_MIN} sello al día`)
        .max(DAILY_STAMPS_MAX, `Máximo ${DAILY_STAMPS_MAX} sellos al día`)
        .default(1),
    // null = el premio no vence.
    rewardExpiryDays: z.coerce
        .number({ error: 'Indica los días para reclamar el premio' })
        .int('Los días deben ser un número entero')
        .min(REWARD_EXPIRY_MIN, `Mínimo ${REWARD_EXPIRY_MIN} día`)
        .max(REWARD_EXPIRY_MAX, `Máximo ${REWARD_EXPIRY_MAX} días`)
        .nullable()
        .default(null),
    conditions: z
        .string()
        .trim()
        .max(CONDITIONS_MAX, `Las condiciones pueden tener hasta ${CONDITIONS_MAX} caracteres`)
        .nullish()
        .transform((v) => v || null),
    // FID-29 / FID-30
    inactiveDays: z.coerce
        .number({ error: 'Indica los días' })
        .int('Los días deben ser un número entero')
        .min(INACTIVE_DAYS_MIN, `Mínimo ${INACTIVE_DAYS_MIN} días`)
        .max(INACTIVE_DAYS_MAX, `Máximo ${INACTIVE_DAYS_MAX} días`)
        .default(INACTIVE_DAYS_DEFAULT),
    reactivationEnabled: z.boolean().default(true),
    reactivationMessage: reactivationText,
    reactivationMessageEmpty: reactivationText,
}).superRefine((data, ctx) => {
    // No tiene sentido dar en un día más sellos de los que pide el premio.
    if (data.stampMode === STAMP_MODES.PURCHASE && data.maxStampsPerDay > data.stampsRequired) {
        ctx.addIssue({
            code: 'custom',
            path: ['maxStampsPerDay'],
            message: `No puede ser mayor que los sellos del premio (${data.stampsRequired})`,
        });
    }
}).transform((data) =>
    // Por visita siempre es 1 sello al día, diga lo que diga el formulario.
    data.stampMode === STAMP_MODES.VISIT ? { ...data, maxStampsPerDay: 1 } : data
);

// ── Banner con sellos (heroImage de Google Wallet, 1032×336) ─────────────

export const BANNER_WIDTH = 1032;
export const BANNER_HEIGHT = 336;

function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function patternDef(pattern, ink) {
    const o = 0.09;
    switch (pattern) {
        case 'dots':
            return `<pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="3" fill="${ink}" fill-opacity="${o}"/></pattern>`;
        case 'stripes':
            return `<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="12" fill="${ink}" fill-opacity="${o}"/></pattern>`;
        case 'waves':
            return `<pattern id="p" width="80" height="40" patternUnits="userSpaceOnUse"><path d="M0 20 Q20 4 40 20 T80 20" fill="none" stroke="${ink}" stroke-opacity="${o + 0.03}" stroke-width="4"/></pattern>`;
        case 'diagonal':
            return `<pattern id="p" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="32" fill="${ink}" fill-opacity="${o}"/></pattern>`;
        case 'circles':
            return `<pattern id="p" width="72" height="72" patternUnits="userSpaceOnUse"><circle cx="36" cy="36" r="22" fill="none" stroke="${ink}" stroke-opacity="${o + 0.03}" stroke-width="4"/></pattern>`;
        default:
            return `<pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${ink}" stroke-opacity="${o + 0.02}" stroke-width="2"/></pattern>`;
    }
}

/**
 * SVG del banner con `filled` de `required` sellos llenos.
 * Solo usa valores validados (color hex, ids de plantilla e ícono): ningún texto
 * del usuario entra al SVG.
 */
export function buildStampBannerSvg({ template, backgroundColor, stampIcon, stampsRequired, filled = 0 }) {
    const tpl = findTemplate(template);
    const icon = findStampIcon(stampIcon);
    const bg = /^#[0-9A-Fa-f]{6}$/.test(backgroundColor || '') ? backgroundColor : tpl.backgroundColor;
    const required = Math.min(STAMPS_MAX, Math.max(1, Math.trunc(stampsRequired) || 1));
    const done = Math.min(required, Math.max(0, Math.trunc(filled) || 0));

    // En fondos claros los sellos van en navy; en oscuros, en blanco.
    const light = luminance(bg) > 0.62;
    const ink = light ? '#16173D' : '#FFFFFF';

    const rows = required > 10 ? 2 : 1;
    const perRow = Math.ceil(required / rows);
    const padX = 56;
    const gap = 18;
    const maxByWidth = (BANNER_WIDTH - padX * 2 - gap * (perRow - 1)) / perRow;
    const maxByHeight = rows === 1 ? 150 : (BANNER_HEIGHT - 72 - gap) / 2;
    const d = Math.floor(Math.min(maxByWidth, maxByHeight, 150));
    const r = d / 2;
    const blockH = rows * d + (rows - 1) * gap;
    const top = (BANNER_HEIGHT - blockH) / 2;

    const stamps = [];
    for (let i = 0; i < required; i += 1) {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? required - perRow * (rows - 1) : perRow;
        const col = i - row * perRow;
        const rowW = inRow * d + (inRow - 1) * gap;
        const cx = (BANNER_WIDTH - rowW) / 2 + col * (d + gap) + r;
        const cy = top + row * (d + gap) + r;
        const isFilled = i < done;
        const iconSize = d * 0.5;
        const scale = iconSize / 24;
        const ix = cx - iconSize / 2;
        const iy = cy - iconSize / 2;

        if (isFilled) {
            stamps.push(
                `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${ink}"/>` +
                    `<g transform="translate(${ix} ${iy}) scale(${scale})"><path d="${icon.path}" fill="none" stroke="${bg}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`
            );
        } else {
            stamps.push(
                `<circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="${ink}" fill-opacity="0.06" stroke="${ink}" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="7 7"/>` +
                    `<g transform="translate(${ix} ${iy}) scale(${scale})" opacity="0.28"><path d="${icon.path}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`
            );
        }
    }

    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${BANNER_WIDTH}" height="${BANNER_HEIGHT}" viewBox="0 0 ${BANNER_WIDTH} ${BANNER_HEIGHT}">` +
        `<defs>${patternDef(tpl.pattern, ink)}</defs>` +
        `<rect width="${BANNER_WIDTH}" height="${BANNER_HEIGHT}" fill="${bg}"/>` +
        `<rect width="${BANNER_WIDTH}" height="${BANNER_HEIGHT}" fill="url(#p)"/>` +
        stamps.join('') +
        `</svg>`
    );
}
