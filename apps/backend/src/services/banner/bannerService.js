// Banner con sellos (FID-14): PNG 1032×336 generado con sharp desde el SVG
// compartido. Se guarda en disco por programa, versión de diseño y sellos llenos.
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { buildStampBannerSvg } from '@rebono/shared';
import { STORAGE_DIR, isPubliclyReachable } from '#services/storage/fileStorage.js';

const PUBLIC_API_URL = () => (process.env.PUBLIC_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

export function bannerUrl(programId, filled, designVersion) {
    return `${PUBLIC_API_URL()}/api/public/programs/${programId}/banner/${filled}.png?v=${designVersion}`;
}

/** URL del banner solo si Google puede descargarla (https pública); si no, null. */
export function publicBannerUrl(programId, filled, designVersion) {
    const url = bannerUrl(programId, filled, designVersion);
    return isPubliclyReachable(url) ? url : null;
}

/** Ruta del PNG en caché (lo genera si aún no existe). */
export async function getBannerFile(program, filled) {
    const dir = path.join(STORAGE_DIR, 'banners', program.id);
    const file = path.join(dir, `v${program.design_version}-${filled}.png`);

    try {
        await fs.access(file);
        return file;
    } catch {
        // No existe: se genera abajo.
    }

    const svg = buildStampBannerSvg({
        template: program.template,
        backgroundColor: program.background_color,
        stampIcon: program.stamp_icon,
        stampsRequired: program.stamps_required,
        filled,
    });
    const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();

    await fs.mkdir(dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, png);
    await fs.rename(tmp, file);
    return file;
}
