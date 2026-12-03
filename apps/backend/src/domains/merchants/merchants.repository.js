// merchants es la raíz del multi-tenant: no se filtra por merchant_id.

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
