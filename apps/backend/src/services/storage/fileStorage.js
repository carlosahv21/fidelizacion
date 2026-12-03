// Almacenamiento de archivos públicos (logos). FID-12: disco local en
// STORAGE_DIR, servido por el API en /storage. En producción se cambiará por un
// bucket (como en Passo) manteniendo estas mismas funciones.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export const STORAGE_DIR = path.resolve(backendRoot, process.env.STORAGE_DIR || 'storage');

const PUBLIC_API_URL = () => (process.env.PUBLIC_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

/** Guarda un archivo en STORAGE_DIR/<relPath>. */
export async function saveFile(relPath, buffer) {
    const full = path.join(STORAGE_DIR, relPath);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer);
    return relPath;
}

/** Borra un archivo si existe. Nunca falla por un archivo que ya no está. */
export async function deleteFile(relPath) {
    if (!relPath) return;
    const full = path.join(STORAGE_DIR, relPath);
    // Evita salir de STORAGE_DIR con rutas raras.
    if (!full.startsWith(STORAGE_DIR + path.sep)) return;
    await fs.unlink(full).catch((err) => {
        if (err.code !== 'ENOENT') console.error(`[Storage] No se pudo borrar ${relPath}: ${err.message}`);
    });
}

export function publicUrl(relPath) {
    return relPath ? `${PUBLIC_API_URL()}/storage/${relPath}` : null;
}

/** ¿Google Wallet puede descargar esta URL? Solo https y no local. */
export function isPubliclyReachable(url) {
    try {
        const { protocol, hostname } = new URL(url);
        return protocol === 'https:' && !['localhost', '127.0.0.1', '::1'].includes(hostname);
    } catch {
        return false;
    }
}
