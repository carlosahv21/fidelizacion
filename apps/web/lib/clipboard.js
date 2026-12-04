/**
 * Copia texto al portapapeles. navigator.clipboard solo existe en páginas
 * seguras (https o localhost): al abrir el panel con la IP del Mac (http) no
 * está, así que se usa el método clásico con un textarea oculto.
 */
export async function copyText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Sin permiso o sin foco: se intenta el método clásico.
        }
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    textarea.remove();
    if (!ok) throw new Error('No se pudo copiar. Selecciona el texto y cópialo a mano.');
}
