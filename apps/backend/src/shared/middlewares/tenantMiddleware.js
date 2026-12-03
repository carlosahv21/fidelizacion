// Fija el comercio de cada petición en req.merchantId.
//
// TEMPORAL (FID-10): mientras no hay login, el comercio llega en el header
// X-Merchant-Id y SOLO funciona en desarrollo con DEV_TENANT_HEADER=true.
// FID-11 reemplaza esto por el comercio del usuario autenticado (la sesión).
// En producción, sin login, toda ruta del comercio responde 401.
import AppError from '#shared/utils/AppError.js';
import asyncHandler from '#shared/utils/asyncHandler.js';
import { findActiveMerchantById } from '#domains/merchants/merchants.repository.js';
import { DEV_MERCHANT_HEADER, isUuid } from '@fidelizacion/shared';

export const isDevTenantHeaderEnabled = () =>
    process.env.NODE_ENV !== 'production' && process.env.DEV_TENANT_HEADER === 'true';

const tenantMiddleware = asyncHandler(async (req, res, next) => {
    if (!isDevTenantHeaderEnabled()) {
        throw new AppError('Autenticación requerida', 401, 'AUTH_REQUIRED');
    }

    const merchantId = req.get(DEV_MERCHANT_HEADER);

    if (!merchantId) {
        throw new AppError(`Falta el header ${DEV_MERCHANT_HEADER} con el id del comercio`, 400, 'MERCHANT_REQUIRED');
    }

    if (!isUuid(merchantId)) {
        throw new AppError(`El header ${DEV_MERCHANT_HEADER} debe ser un UUID válido`, 400, 'MERCHANT_INVALID');
    }

    const merchant = await findActiveMerchantById(merchantId);
    if (!merchant) {
        throw new AppError('Comercio no encontrado o inactivo', 403, 'MERCHANT_FORBIDDEN');
    }

    req.merchantId = merchant.id;
    next();
});

export default tenantMiddleware;
