// Autorización y política de tratamiento de datos personales (Ley 1581 de 2012)
// para el registro de clientes (FID-18). TEXTO BASE: Carlos lo revisa antes de
// producción. Si el texto cambia, sube CONSENT_VERSION: cada cliente guarda la
// versión que aceptó como constancia.

export const CONSENT_VERSION = 'habeas-data-v1';
export const CONSENT_UPDATED_AT = '2026-12-04';

/** Texto corto de la casilla del formulario. */
export const consentLabel = (merchantName) =>
    `Autorizo a ${merchantName} a tratar mis datos personales para crear y gestionar mi tarjeta de fidelización y enviarme avisos sobre mis sellos y premios, según la política de tratamiento de datos.`;

/**
 * Política completa, en secciones { title, paragraphs }.
 * @param {{ name: string, phone?: string|null, city?: string|null }} merchant
 */
export function buildPrivacyPolicy(merchant) {
    const contact = [merchant.phone && `al teléfono ${merchant.phone}`, 'directamente en el local'].filter(Boolean).join(' o ');
    const where = merchant.city ? `, ubicado en ${merchant.city}` : '';

    return [
        {
            title: 'Responsable del tratamiento',
            paragraphs: [
                `${merchant.name}${where}, es el responsable de los datos personales que entregas al registrarte en su programa de fidelización. Puedes contactarlo ${contact}.`,
                'Rebono es la plataforma tecnológica que guarda y procesa estos datos por cuenta del comercio (encargado del tratamiento). No los vende ni los usa para fines propios.',
            ],
        },
        {
            title: 'Qué datos recogemos',
            paragraphs: [
                'Tu nombre, tu número de celular y, si decides darla, tu fecha de cumpleaños. También el historial de tu tarjeta: sellos recibidos, premios ganados y canjeados.',
            ],
        },
        {
            title: 'Para qué los usamos',
            paragraphs: [
                'Crear y administrar tu tarjeta de fidelización digital, registrar tus sellos y premios, identificarte cuando reclames un premio y enviarte avisos sobre tu tarjeta (por ejemplo, cuando completes los sellos o tu premio esté por vencer) a través de Google Wallet o de los canales que autorices.',
                'El comercio también puede usar estadísticas generales de su programa para mejorar su servicio.',
            ],
        },
        {
            title: 'Tus derechos',
            paragraphs: [
                'Como titular de los datos puedes, en cualquier momento y de forma gratuita: conocer, actualizar y rectificar tus datos; pedir prueba de esta autorización; saber cómo se han usado; revocar la autorización o pedir que se borren tus datos cuando no exista un deber legal de conservarlos; y presentar quejas ante la Superintendencia de Industria y Comercio.',
            ],
        },
        {
            title: 'Cómo ejercerlos',
            paragraphs: [
                `Comunícate con ${merchant.name} ${contact}. Las consultas se responden en máximo diez (10) días hábiles y los reclamos en máximo quince (15) días hábiles, según la Ley 1581 de 2012.`,
            ],
        },
        {
            title: 'Cuánto tiempo los guardamos',
            paragraphs: [
                'Mientras tu tarjeta esté activa o hasta que pidas que se borren. La constancia de tu autorización se conserva el tiempo que exija la ley.',
            ],
        },
    ];
}
