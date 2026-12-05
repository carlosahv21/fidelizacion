import sharp from 'sharp';
import AppError from '#shared/utils/AppError.js';
import { deleteFile, publicUrl, saveFile } from '#services/storage/fileStorage.js';
import { syncMerchantClasses } from '#services/googleWallet/googleWallet.service.js';
import {
    findMerchantProfile,
    setMerchantLogoPath,
    updateMerchantProfile,
} from './merchants.repository.js';

const LOGO_SIZE = 660;

/** Fila de merchants → lo que ve el API. */
export function toProfilePayload(row) {
    return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        category: row.category,
        phone: row.phone,
        address: row.address,
        city: row.city,
        instagram: row.instagram,
        brandColor: row.brand_color,
        logoUrl: publicUrl(row.logo_path),
        openingTime: row.opening_time ? row.opening_time.slice(0, 5) : null,
        closingTime: row.closing_time ? row.closing_time.slice(0, 5) : null,
    };
}

export async function getProfile(merchantId) {
    const row = await findMerchantProfile(merchantId);
    if (!row) throw new AppError('Comercio no encontrado', 404, 'NOT_FOUND');
    return toProfilePayload(row);
}

/** Guarda el perfil y lleva el nombre nuevo a las plantillas de Google Wallet. */
export async function saveProfile(merchantId, data) {
    await updateMerchantProfile(merchantId, data);
    const walletSync = await syncMerchantClasses(merchantId);
    return { profile: await getProfile(merchantId), walletSync };
}

/**
 * Normaliza el logo a PNG cuadrado de 660×660 sin recortar (fondo transparente),
 * lo guarda y borra el anterior.
 */
export async function replaceLogo(merchantId, buffer) {
    let png;
    try {
        png = await sharp(buffer)
            .rotate()
            .ensureAlpha()
            .resize(LOGO_SIZE, LOGO_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .png()
            .toBuffer();
    } catch {
        throw new AppError('El archivo no es una imagen válida', 400, 'INVALID_IMAGE');
    }

    const previous = await findMerchantProfile(merchantId);
    const relPath = await saveFile(`logos/${merchantId}-${Date.now()}.png`, png);
    await setMerchantLogoPath(merchantId, relPath);
    await deleteFile(previous?.logo_path);

    const walletSync = await syncMerchantClasses(merchantId);
    return { profile: await getProfile(merchantId), walletSync };
}

export async function removeLogo(merchantId) {
    const previous = await findMerchantProfile(merchantId);
    await setMerchantLogoPath(merchantId, null);
    await deleteFile(previous?.logo_path);
    return { profile: await getProfile(merchantId) };
}
