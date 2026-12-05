// Cliente mínimo de la API REST de Google Wallet (walletobjects v1) y firma
// del enlace "Agregar a Google Wallet".
import { JWT } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { getGoogleWalletConfig } from '#config/googleWallet.js';

const BASE_URL = 'https://walletobjects.googleapis.com/walletobjects/v1';
// GOOGLE_WALLET_API_URL permite apuntar a otra dirección (p. ej. una que no
// responde, para probar los reintentos de FID-20 sin desconectar el Mac).
const apiBaseUrl = () => (process.env.GOOGLE_WALLET_API_URL || BASE_URL).replace(/\/+$/, '');
const SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';
const SAVE_URL = 'https://pay.google.com/gp/v/save/';

let authClient = null;

function getAuthClient() {
    if (!authClient) {
        const { credentials } = getGoogleWalletConfig();
        authClient = new JWT({
            email: credentials.client_email,
            key: credentials.private_key,
            scopes: [SCOPE],
        });
    }
    return authClient;
}

export class GoogleWalletApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

/**
 * Llama a la API. Devuelve el cuerpo de la respuesta o lanza GoogleWalletApiError
 * con el status HTTP de Google (409 = ya existe, 404 = no existe, etc.).
 */
export async function walletRequest(method, resourcePath, data) {
    const client = getAuthClient();
    try {
        const res = await client.request({ url: `${apiBaseUrl()}${resourcePath}`, method, data });
        return res.data;
    } catch (err) {
        const status = err.response?.status ?? err.status ?? 0;
        // Mensaje de Google sin el cuerpo de la petición (que lleva datos del cliente).
        const message = err.response?.data?.error?.message || err.message || 'Error desconocido';
        throw new GoogleWalletApiError(status, message);
    }
}

/** Enlace firmado (JWT RS256) que agrega un objeto ya creado al Wallet del usuario. */
export function buildSaveUrl(loyaltyObjectId) {
    const { credentials } = getGoogleWalletConfig();
    const claims = {
        iss: credentials.client_email,
        aud: 'google',
        typ: 'savetowallet',
        origins: [],
        payload: { loyaltyObjects: [{ id: loyaltyObjectId }] },
    };
    const token = jwt.sign(claims, credentials.private_key, { algorithm: 'RS256' });
    return `${SAVE_URL}${token}`;
}
