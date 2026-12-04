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

export const customerSignupSchema = z.object({
    name: z
        .string({ error: 'Escribe tu nombre' })
        .trim()
        .min(1, 'Escribe tu nombre')
        .min(2, 'Tu nombre debe tener al menos 2 letras')
        .max(80, 'El nombre es demasiado largo'),
    phone: z
        .string({ error: 'Escribe tu celular' })
        .trim()
        .min(1, 'Escribe tu celular')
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
    consent: z.literal(true, { error: 'Para crear tu tarjeta debes aceptar el tratamiento de tus datos' }),
});

// ── Distribución de la tarjeta (FID-19) ───────────────────────────────

/** Mensaje para enviar la tarjeta por WhatsApp desde el celular del comercio. */
export const walletShareMessage = ({ customerName, merchantName, saveUrl }) =>
    `Hola ${String(customerName || '').split(' ')[0]}, esta es tu tarjeta de ${merchantName}. Agrégala a Google Wallet aquí: ${saveUrl}`;

/** Enlace de WhatsApp (wa.me) a un celular colombiano con el mensaje listo. */
export const whatsappLink = (phone, text) => `https://wa.me/57${phone}?text=${encodeURIComponent(text)}`;
