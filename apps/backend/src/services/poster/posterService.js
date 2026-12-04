// Afiche para imprimir (FID-17): tamaño carta, con el color y el logo del
// comercio, el banner de sellos, el premio y el QR de registro.
import fs from 'fs/promises';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getBannerFile } from '#services/banner/bannerService.js';
import { STORAGE_DIR } from '#services/storage/fileStorage.js';

const PAGE_W = 612; // carta: 8.5 × 11 in
const PAGE_H = 792;
const NAVY = '#16173D';
const MUTED = '#6B6E8A';

const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

const luminance = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

// Las fuentes estándar del PDF solo traen Latin-1 (tildes y ñ sí; emojis no).
const pdfSafe = (text) => (text || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').replace(/\s+/g, ' ').trim();

function wrapLines(text, font, size, maxWidth) {
    const words = pdfSafe(text).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
        else {
            lines.push(line);
            line = word;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function drawCentered(page, text, { y, font, size, color }) {
    const safe = pdfSafe(text);
    const width = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: (PAGE_W - width) / 2, y, font, size, color });
}

/** Dibuja líneas centradas hacia abajo desde `y` y devuelve la y siguiente. */
function drawParagraph(page, text, { y, font, size, color, maxWidth, maxLines = 3, lineGap = 1.2 }) {
    const lines = wrapLines(text, font, size, maxWidth).slice(0, maxLines);
    let cursor = y;
    for (const line of lines) {
        drawCentered(page, line, { y: cursor, font, size, color });
        cursor -= size * lineGap;
    }
    return cursor;
}

async function readLogo(logoPath) {
    if (!logoPath) return null;
    const full = path.join(STORAGE_DIR, logoPath);
    if (!full.startsWith(STORAGE_DIR + path.sep)) return null;
    return fs.readFile(full).catch(() => null);
}

const initials = (name) =>
    pdfSafe(name)
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('') || 'R';

/**
 * @param {object} args
 * @param {object} args.merchant  fila de merchants (name, logo_path, brand_color)
 * @param {object} args.program   fila de loyalty_programs (con los campos de diseño)
 * @param {string} args.url       enlace de registro
 * @param {Buffer} args.qrPng     QR del enlace
 * @returns {Promise<Buffer>}
 */
export async function buildPosterPdf({ merchant, program, url, qrPng }) {
    const pdf = await PDFDocument.create();
    pdf.setTitle(pdfSafe(`${merchant.name} - ${program.name}`));
    pdf.setCreator('Rebono');

    const page = pdf.addPage([PAGE_W, PAGE_H]);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const bg = program.background_color;
    const ink = luminance(bg) > 0.62 ? hexToRgb(NAVY) : rgb(1, 1, 1);
    const navy = hexToRgb(NAVY);
    const muted = hexToRgb(MUTED);

    // ── Banda superior con el color de la tarjeta ──
    const bandH = 372;
    page.drawRectangle({ x: 0, y: PAGE_H - bandH, width: PAGE_W, height: bandH, color: hexToRgb(bg) });

    // Logo (o iniciales) en un círculo blanco.
    const logoSize = 72;
    const logoY = PAGE_H - 40 - logoSize;
    page.drawCircle({ x: PAGE_W / 2, y: logoY + logoSize / 2, size: logoSize / 2 + 4, color: rgb(1, 1, 1) });
    const logoBytes = await readLogo(merchant.logo_path);
    const logo = logoBytes ? await pdf.embedPng(logoBytes).catch(() => null) : null;
    if (logo) {
        page.drawImage(logo, { x: PAGE_W / 2 - logoSize / 2, y: logoY, width: logoSize, height: logoSize });
    } else {
        const text = initials(merchant.name);
        const size = 26;
        const w = bold.widthOfTextAtSize(text, size);
        page.drawText(text, { x: PAGE_W / 2 - w / 2, y: logoY + logoSize / 2 - size / 3, font: bold, size, color: hexToRgb(merchant.brand_color || NAVY) });
    }

    drawCentered(page, merchant.name, { y: logoY - 30, font: bold, size: 18, color: ink });
    drawCentered(page, 'Escanea y empieza a ganar', { y: logoY - 72, font: bold, size: 32, color: ink });

    // Banner con los sellos (el mismo de Google Wallet).
    const bannerFile = await getBannerFile(program, 0);
    const banner = await pdf.embedPng(await fs.readFile(bannerFile));
    const bannerW = 480;
    const bannerH = (bannerW * banner.height) / banner.width;
    page.drawImage(banner, { x: (PAGE_W - bannerW) / 2, y: PAGE_H - bandH + 24, width: bannerW, height: bannerH });

    // ── Premio ──
    let y = PAGE_H - bandH - 40;
    drawCentered(page, `Junta ${program.stamps_required} sellos y gana:`, { y, font: regular, size: 15, color: muted });
    y = drawParagraph(page, program.reward_description, { y: y - 30, font: bold, size: 24, color: navy, maxWidth: 480, maxLines: 2 });

    // ── QR ──
    const qr = await pdf.embedPng(qrPng);
    const qrSize = 210;
    const qrY = y - 8 - qrSize;
    page.drawImage(qr, { x: (PAGE_W - qrSize) / 2, y: qrY, width: qrSize, height: qrSize });
    drawCentered(page, url.replace(/^https?:\/\//, ''), { y: qrY - 16, font: regular, size: 10, color: muted });

    // ── Pasos y pie ──
    drawCentered(page, '1. Escanea el código  ·  2. Deja tu nombre y celular  ·  3. Guarda la tarjeta en tu Wallet', {
        y: 70,
        font: regular,
        size: 11,
        color: navy,
    });
    drawCentered(page, 'Tarjeta digital: sin apps y sin tarjetas de papel que se pierden', { y: 50, font: regular, size: 9, color: muted });
    drawCentered(page, 'rebono', { y: 28, font: bold, size: 10, color: muted });

    return Buffer.from(await pdf.save());
}
