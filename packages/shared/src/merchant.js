// Perfil del establecimiento (FID-12). Lo usan el backend y la web.
import { z } from 'zod';

export const MERCHANT_CATEGORIES = Object.freeze([
    { value: 'cafeteria', label: 'Cafetería' },
    { value: 'restaurante', label: 'Restaurante' },
    { value: 'panaderia', label: 'Panadería' },
    { value: 'barberia', label: 'Barbería' },
    { value: 'salon_unas', label: 'Salón de uñas' },
    { value: 'peluqueria', label: 'Peluquería' },
    { value: 'otro', label: 'Otro' },
]);

export const MERCHANT_CATEGORY_VALUES = MERCHANT_CATEGORIES.map((c) => c.value);

export const DEFAULT_BRAND_COLOR = '#6A4CE0';

/** 8 colores sugeridos para el color de marca del comercio. */
export const BRAND_COLOR_PRESETS = Object.freeze([
    '#6A4CE0', // violeta Rebono
    '#16173D', // navy
    '#4A2C1D', // café
    '#E8553A', // coral
    '#2E8A3E', // verde
    '#1F5FA8', // azul
    '#C2185B', // fucsia
    '#F59E0B', // ámbar
]);

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/**
 * Teléfono colombiano: celular (3XX XXX XXXX) o fijo (60X XXX XXXX).
 * Acepta espacios, guiones, paréntesis y el prefijo +57; se guarda con 10 dígitos.
 */
const phone = z
    .string({ error: 'Ingresa el teléfono o WhatsApp' })
    .trim()
    .min(1, 'Ingresa el teléfono o WhatsApp')
    .transform((v) => v.replace(/[\s\-().]/g, '').replace(/^\+?57(?=\d{10}$)/, ''))
    .pipe(z.string().regex(/^(3\d{9}|60\d{8})$/, 'Ingresa un número colombiano de 10 dígitos'));

/** Instagram opcional: sin @, solo letras, números, punto y guion bajo. Vacío → null. */
const instagram = z
    .string()
    .trim()
    .transform((v) => v.replace(/^@+/, ''))
    .pipe(
        z.union([
            z.literal('').transform(() => null),
            z.string().regex(/^[A-Za-z0-9._]{1,30}$/, 'Usuario de Instagram no válido'),
        ])
    )
    .nullish()
    .transform((v) => v ?? null);

export const merchantProfileSchema = z.object({
    name: z
        .string({ error: 'Ingresa el nombre del negocio' })
        .trim()
        .min(1, 'Ingresa el nombre del negocio')
        .min(2, 'El nombre del negocio debe tener al menos 2 caracteres')
        .max(150, 'El nombre del negocio es demasiado largo'),
    category: z.enum(MERCHANT_CATEGORY_VALUES, { error: 'Elige una categoría' }),
    phone,
    address: z
        .string({ error: 'Ingresa la dirección' })
        .trim()
        .min(1, 'Ingresa la dirección')
        .max(200, 'La dirección es demasiado larga'),
    city: z
        .string({ error: 'Ingresa la ciudad' })
        .trim()
        .min(1, 'Ingresa la ciudad')
        .max(80, 'La ciudad es demasiado larga'),
    instagram,
    brandColor: z
        .string({ error: 'Elige un color' })
        .trim()
        .regex(HEX_COLOR, 'El color debe tener el formato #RRGGBB')
        .transform((v) => v.toUpperCase()),
});
