// Configuración de Google Wallet. Se carga la primera vez que se usa (no al
// arrancar), así el API funciona aunque Wallet aún no esté configurado.
//
// Credenciales de la cuenta de servicio (NUNCA en el repo):
//   GOOGLE_WALLET_CREDENTIALS_BASE64 → JSON en base64 (producción)
//   GOOGLE_WALLET_CREDENTIALS_PATH   → ruta al JSON fuera del repo (local)
import fs from 'fs';
import os from 'os';
import path from 'path';
import AppError from '#shared/utils/AppError.js';

let cached = null;

const expandHome = (p) => (p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p);

function notConfigured(detail) {
    console.error(`[GoogleWallet] Configuración incompleta: ${detail}`);
    return new AppError('Google Wallet no está configurado en el servidor', 503, 'GOOGLE_WALLET_NOT_CONFIGURED');
}

function readCredentials() {
    let raw;

    if (process.env.GOOGLE_WALLET_CREDENTIALS_BASE64) {
        raw = Buffer.from(process.env.GOOGLE_WALLET_CREDENTIALS_BASE64, 'base64').toString('utf8');
    } else if (process.env.GOOGLE_WALLET_CREDENTIALS_PATH) {
        const file = expandHome(process.env.GOOGLE_WALLET_CREDENTIALS_PATH);
        try {
            raw = fs.readFileSync(file, 'utf8');
        } catch {
            // Solo la ruta, nunca el contenido.
            throw notConfigured(`no se pudo leer GOOGLE_WALLET_CREDENTIALS_PATH (${file})`);
        }
    } else {
        throw notConfigured('falta GOOGLE_WALLET_CREDENTIALS_PATH o GOOGLE_WALLET_CREDENTIALS_BASE64');
    }

    let json;
    try {
        json = JSON.parse(raw);
    } catch {
        throw notConfigured('las credenciales no son un JSON válido');
    }

    if (!json.client_email || !json.private_key) {
        throw notConfigured('al JSON de credenciales le falta client_email o private_key');
    }

    return { client_email: json.client_email, private_key: json.private_key };
}

export function getGoogleWalletConfig() {
    if (cached) return cached;

    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
    if (!issuerId || !/^\d+$/.test(issuerId)) {
        throw notConfigured('GOOGLE_WALLET_ISSUER_ID falta o no es numérico');
    }

    const defaultLogoUrl = process.env.WALLET_DEFAULT_LOGO_URL;
    if (!defaultLogoUrl || !defaultLogoUrl.startsWith('https://')) {
        throw notConfigured('WALLET_DEFAULT_LOGO_URL falta o no es https');
    }

    cached = { issuerId, defaultLogoUrl, credentials: readCredentials() };
    return cached;
}
