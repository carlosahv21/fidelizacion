// Panel de superadministrador (FID-35): acciones del registro y validaciones.
import { z } from 'zod';

export const ADMIN_ACTIONS = Object.freeze({
    MERCHANT_SUSPENDED: 'merchant_suspended',
    MERCHANT_REACTIVATED: 'merchant_reactivated',
    OWNER_PASSWORD_RESET: 'owner_password_reset',
    MERCHANT_CREATED: 'merchant_created',
    WALLET_RETRY: 'wallet_retry',
    NOTICE_CREATED: 'notice_created',
    NOTICE_DELETED: 'notice_deleted',
});

export const ADMIN_ACTION_LABELS = Object.freeze({
    merchant_suspended: 'Comercio suspendido',
    merchant_reactivated: 'Comercio reactivado',
    owner_password_reset: 'Contraseña del dueño restablecida',
    merchant_created: 'Comercio creado',
    wallet_retry: 'Reintento de Wallet',
    notice_created: 'Aviso enviado',
    notice_deleted: 'Aviso borrado',
});

/** Comercios sin movimientos en estos días aparecen como "sin actividad". */
export const ADMIN_INACTIVE_MERCHANT_DAYS = 14;
/** Tope de tarjetas por clic en "Reintentar Wallet". */
export const ADMIN_WALLET_RETRY_LIMIT = 200;

const text = (label, min, max) =>
    z
        .string({ error: `Escribe ${label}` })
        .trim()
        .min(1, `Escribe ${label}`)
        .min(min, `Debe tener al menos ${min} caracteres`)
        .max(max, `Máximo ${max} caracteres`);

export const suspendMerchantSchema = z.object({ reason: text('el motivo', 5, 300) });

export const adminCreateMerchantSchema = z.object({
    businessName: text('el nombre del negocio', 2, 150),
    ownerName: text('el nombre del dueño', 2, 120),
    email: z
        .string({ error: 'Escribe el correo' })
        .trim()
        .toLowerCase()
        .min(1, 'Escribe el correo')
        .max(255, 'El correo es demasiado largo')
        .pipe(z.email('Escribe un correo válido')),
});

/** Aviso de Rebono (FID-35 + FID-48): a todos o a un comercio; al dueño o a todo el equipo. */
export const noticeSchema = z.object({
    title: text('el título', 3, 160),
    body: z.string().trim().max(500, 'Máximo 500 caracteres').nullish().transform((v) => v || null),
    link: z
        .string()
        .trim()
        .max(300, 'Máximo 300 caracteres')
        .nullish()
        .transform((v) => v || null)
        .refine((v) => !v || /^(https:\/\/|\/panel)/.test(v), { error: 'Usa un enlace https:// o una ruta del panel (/panel/...)' }),
    // '' o null = todos los comercios.
    merchantId: z.preprocess((v) => v || null, z.uuid('Comercio no válido').nullable()),
    audience: z.enum(['owner', 'all'], { error: 'Elige quién lo recibe' }),
});
