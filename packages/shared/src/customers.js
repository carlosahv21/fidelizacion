// Registro de clientes desde el QR del local (FID-18).
import { z } from 'zod';

/**
 * Celular colombiano → 10 dígitos que empiezan por 3 ("3001234567").
 * Acepta +57, 57, espacios, guiones, puntos y paréntesis. Devuelve null si no es válido.
 */
export function normalizeColombianMobile(input) {
    let digits = String(input ?? '').replace(/[\s\-().]/g, '');
    if (digits.startsWith('+')) digits = digits.slice(1);
    if (!/^\d+$/.test(digits)) return null;
    if (digits.length === 12 && digits.startsWith('57')) digits = digits.slice(2);
    return /^3\d{9}$/.test(digits) ? digits : null;
}

/** "3001234567" → "300 123 4567" */
export const formatColombianMobile = (phone) =>
    /^\d{10}$/.test(phone || '') ? `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}` : phone || '';

const isPastDate = (value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.getUTCFullYear() >= 1900 && date < new Date();
};

/** Campos del cliente. `self`: lo llena el propio cliente (mensajes en segunda persona). */
const customerFields = (self) => ({
    name: z
        .string({ error: self ? 'Escribe tu nombre' : 'Escribe el nombre' })
        .trim()
        .min(1, self ? 'Escribe tu nombre' : 'Escribe el nombre')
        .min(2, self ? 'Tu nombre debe tener al menos 2 letras' : 'El nombre debe tener al menos 2 letras')
        .max(80, 'El nombre es demasiado largo'),
    phone: z
        .string({ error: self ? 'Escribe tu celular' : 'Escribe el celular' })
        .trim()
        .min(1, self ? 'Escribe tu celular' : 'Escribe el celular')
        .transform((value, ctx) => {
            const phone = normalizeColombianMobile(value);
            if (!phone) {
                ctx.addIssue({ code: 'custom', message: 'Escribe un celular colombiano de 10 dígitos (empieza por 3)' });
                return z.NEVER;
            }
            return phone;
        }),
    // Opcional: '' o ausente = no lo quiso dar.
    birthDate: z
        .string()
        .trim()
        .nullish()
        .transform((v) => v || null)
        .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isPastDate(v)), 'Revisa la fecha de cumpleaños'),
});

/** Registro del propio cliente desde el QR (FID-18). */
export const customerSignupSchema = z.object({
    ...customerFields(true),
    consent: z.literal(true, { error: 'Para crear tu tarjeta debes aceptar el tratamiento de tus datos' }),
});

/** Alta desde el panel (FID-28): el empleado confirma que el cliente autorizó. */
export const customerCreateSchema = z.object({
    ...customerFields(false),
    consent: z.literal(true, { error: 'Confirma que el cliente autorizó el tratamiento de sus datos' }),
});

/** Edición desde el panel (FID-28). */
export const customerUpdateSchema = z.object(customerFields(false));

// ── Lista y papelera del panel (FID-28) ───────────────────────────────

/** Días en la papelera antes del borrado definitivo (Ley 1581: 15 días hábiles para la supresión). */
export const TRASH_RETENTION_DAYS = 15;
export const ANONYMIZED_CUSTOMER_NAME = 'Cliente eliminado';

export const CUSTOMER_SORTS = Object.freeze(['name', 'stamps', 'last_stamp', 'created_at']);
// 'inactive' (FID-29): N días sin sello según el programa.
export const CUSTOMER_FILTERS = Object.freeze(['all', 'ready', 'new_month', 'inactive']);
export const CUSTOMER_PAGE_SIZES = Object.freeze([10, 25, 50]);
export const DEFAULT_CUSTOMER_PAGE_SIZE = 25;

const DAY_MS = 24 * 60 * 60 * 1000;

/** "hoy", "ayer", "hace 3 días", "hace 2 meses"… */
export function formatRelativeDays(value, now = new Date()) {
    if (!value) return null;
    const days = Math.floor((now.getTime() - new Date(value).getTime()) / DAY_MS);
    if (days <= 0) return 'hoy';
    if (days === 1) return 'ayer';
    if (days < 30) return `hace ${days} días`;
    const months = Math.floor(days / 30);
    if (months < 12) return months === 1 ? 'hace 1 mes' : `hace ${months} meses`;
    const years = Math.floor(days / 365);
    return years === 1 ? 'hace 1 año' : `hace ${years} años`;
}

// ── Distribución de la tarjeta (FID-19) ───────────────────────────────

/** Mensaje para enviar la tarjeta por WhatsApp desde el celular del comercio. */
export const walletShareMessage = ({ customerName, merchantName, saveUrl }) =>
    `Hola ${String(customerName || '').split(' ')[0]}, esta es tu tarjeta de ${merchantName}. Agrégala a Google Wallet aquí: ${saveUrl}`;

/** Enlace de WhatsApp (wa.me) a un celular colombiano con el mensaje listo. */
export const whatsappLink = (phone, text) => `https://wa.me/57${phone}?text=${encodeURIComponent(text)}`;
