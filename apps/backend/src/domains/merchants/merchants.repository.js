// merchants es la raíz del multi-tenant: no se filtra por merchant_id.
import knex from '#config/knex.js';

const SLUG_MAX = 60;

/** "Café La Esquina!" → "cafe-la-esquina". Nunca vacío. */
export function slugify(name) {
    const slug = name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, SLUG_MAX)
        .replace(/-+$/g, '');
    return slug || 'comercio';
}

/** Primer slug libre: base, base-2, base-3… */
async function uniqueSlug(trx, base) {
    const taken = new Set(
        await trx('merchants')
            .where('slug', base)
            .orWhere('slug', 'like', `${base}-%`)
            .pluck('slug')
    );
    if (!taken.has(base)) return base;
    for (let n = 2; ; n += 1) {
        const candidate = `${base}-${n}`;
        if (!taken.has(candidate)) return candidate;
    }
}

/** Crea el comercio dentro de la transacción del registro. */
export async function createMerchant(trx, name) {
    const slug = await uniqueSlug(trx, slugify(name));
    const [merchant] = await trx('merchants').insert({ name, slug }).returning(['id', 'name', 'slug']);
    return merchant;
}

// ── Perfil del establecimiento (FID-12) ────────────────────────────────
// Se filtra por id = merchantId de la sesión: un comercio solo ve y edita el suyo.

const PROFILE_COLUMNS = [
    'id',
    'name',
    'slug',
    'category',
    'phone',
    'address',
    'city',
    'instagram',
    'brand_color',
    'logo_path',
    'opening_time',
    'closing_time',
];

export function findMerchantProfile(merchantId) {
    return knex('merchants').where({ id: merchantId }).first(PROFILE_COLUMNS);
}

/** Actualiza los datos del perfil. El slug nunca se toca. */
export function updateMerchantProfile(merchantId, data) {
    return knex('merchants')
        .where({ id: merchantId })
        .update({
            name: data.name,
            category: data.category,
            phone: data.phone,
            address: data.address,
            city: data.city,
            instagram: data.instagram,
            brand_color: data.brandColor,
            opening_time: data.openingTime ?? null,
            closing_time: data.closingTime ?? null,
            updated_at: knex.fn.now(),
        });
}

export function setMerchantLogoPath(merchantId, logoPath) {
    return knex('merchants').where({ id: merchantId }).update({ logo_path: logoPath, updated_at: knex.fn.now() });
}
