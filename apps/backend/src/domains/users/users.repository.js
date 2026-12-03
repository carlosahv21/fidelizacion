// users no se filtra con scoped(): el login busca por correo antes de conocer
// el comercio. Estas funciones nunca devuelven password_hash salvo
// findUserForLogin, que lo necesita para comparar y no sale del servicio.
import knex from '#config/knex.js';

const SESSION_COLUMNS = [
    'u.id',
    'u.name',
    'u.email',
    'u.role',
    'u.is_active',
    'u.merchant_id',
    'm.name as merchant_name',
    'm.slug as merchant_slug',
    'm.status as merchant_status',
    'm.logo_path as merchant_logo_path',
    'm.brand_color as merchant_brand_color',
];

const withMerchant = () => knex('users as u').leftJoin('merchants as m', 'm.id', 'u.merchant_id');

/** Usuario + comercio para la sesión (sin password_hash). */
export function findSessionUserById(id) {
    return withMerchant().where('u.id', id).first(SESSION_COLUMNS);
}

/** Incluye password_hash: solo para comparar en el login. */
export function findUserForLogin(email) {
    return withMerchant()
        .whereRaw('LOWER(u.email) = ?', [email.toLowerCase()])
        .first([...SESSION_COLUMNS, 'u.password_hash']);
}

export async function emailExists(email, trx = knex) {
    const row = await trx('users').whereRaw('LOWER(email) = ?', [email.toLowerCase()]).first('id');
    return Boolean(row);
}

export async function createUser(trx, { merchantId, role, name, email, passwordHash }) {
    const [user] = await trx('users')
        .insert({ merchant_id: merchantId, role, name, email, password_hash: passwordHash })
        .returning('id');
    return user.id;
}
