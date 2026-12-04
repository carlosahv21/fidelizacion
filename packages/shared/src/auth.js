// Validación de registro e inicio de sesión (FID-11). La usan el backend y la
// web, así los mensajes y las reglas son los mismos en los dos lados.
import { z } from 'zod';
import { normalizeColombianMobile } from './customers.js';

// bcrypt solo usa los primeros 72 bytes de la contraseña.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const email = z
    .string({ error: 'Ingresa tu correo' })
    .trim()
    .toLowerCase()
    .min(1, 'Ingresa tu correo')
    .max(255, 'El correo es demasiado largo')
    .pipe(z.email('Ingresa un correo válido'));

const newPassword = z
    .string({ error: 'Ingresa una contraseña' })
    .min(1, 'Ingresa una contraseña')
    .min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`)
    .max(PASSWORD_MAX, `La contraseña no puede tener más de ${PASSWORD_MAX} caracteres`);

export const registerSchema = z.object({
    businessName: z
        .string({ error: 'Ingresa el nombre del negocio' })
        .trim()
        .min(1, 'Ingresa el nombre del negocio')
        .min(2, 'El nombre del negocio debe tener al menos 2 caracteres')
        .max(150, 'El nombre del negocio es demasiado largo'),
    ownerName: z
        .string({ error: 'Ingresa tu nombre' })
        .trim()
        .min(1, 'Ingresa tu nombre')
        .min(2, 'Tu nombre debe tener al menos 2 caracteres')
        .max(120, 'Tu nombre es demasiado largo'),
    email,
    password: newPassword,
});

const roleField = z.enum(['owner', 'staff'], { error: 'Elige un rol' });

const personName = z
    .string({ error: 'Ingresa el nombre' })
    .trim()
    .min(1, 'Ingresa el nombre')
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(120, 'El nombre es demasiado largo');

/**
 * Celular opcional del miembro (FID-25): sirve para detectar autosellos.
 * '' o null = sin celular. Se guarda normalizado ("3001234567").
 */
const memberPhone = z
    .string()
    .trim()
    .nullish()
    .transform((value, ctx) => {
        if (!value) return null;
        const phone = normalizeColombianMobile(value);
        if (!phone) {
            ctx.addIssue({ code: 'custom', message: 'Escribe un celular colombiano de 10 dígitos (empieza por 3)' });
            return z.NEVER;
        }
        return phone;
    });

/** Alta de un miembro del equipo (FID-13). La contraseña la genera Rebono. */
export const memberCreateSchema = z.object({ name: personName, email, role: roleField, phone: memberPhone });

/** Cambio de rol, estado o celular de un miembro (FID-13, FID-25). */
export const memberUpdateSchema = z
    .object({ role: roleField.optional(), isActive: z.boolean().optional(), phone: memberPhone.optional() })
    .refine((v) => v.role !== undefined || v.isActive !== undefined || v.phone !== undefined, { error: 'No hay cambios para guardar' });

/** "Mi cuenta": nombre propio (FID-13). */
export const accountProfileSchema = z.object({ name: personName });

/** Cambio de la contraseña propia (FID-13). */
export const changePasswordSchema = z
    .object({
        currentPassword: z.string({ error: 'Ingresa tu contraseña actual' }).min(1, 'Ingresa tu contraseña actual'),
        newPassword: newPassword,
    })
    .refine((v) => v.currentPassword !== v.newPassword, {
        error: 'La nueva contraseña debe ser distinta a la actual',
        path: ['newPassword'],
    });

export const loginSchema = z.object({
    email,
    password: z
        .string({ error: 'Ingresa tu contraseña' })
        .min(1, 'Ingresa tu contraseña')
        .max(PASSWORD_MAX, 'Correo o contraseña incorrectos'),
});
