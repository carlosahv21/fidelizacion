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
    'u.must_change_password',
    'u.phone',
    'u.session_version',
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
        .first([...SESSION_COLUMNS, 'u.password_hash', knex.raw('(u.locked_until > now()) AS is_locked')]);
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

export async function createUserWithFlags(trx, { merchantId, role, name, email, passwordHash, mustChangePassword, phone = null }) {
    const [user] = await trx('users')
        .insert({
            merchant_id: merchantId,
            role,
            name,
            email,
            password_hash: passwordHash,
            must_change_password: mustChangePassword,
            phone,
        })
        .returning('id');
    return user.id;
}

/** Ingreso correcto: guarda la fecha y reinicia los intentos fallidos (FID-25). */
export function touchLastLogin(userId) {
    return knex('users').where({ id: userId }).update({ last_login_at: knex.fn.now(), failed_login_count: 0, locked_until: null });
}

/**
 * Contraseña incorrecta (FID-25): suma un intento y, al llegar a `maxAttempts`,
 * bloquea la cuenta `lockMinutes` minutos y reinicia el contador.
 * Devuelve [{ id, merchant_id, name, locked_until, just_locked }].
 */
export function registerFailedLogin(userId, { maxAttempts, lockMinutes }) {
    return knex('users')
        .where({ id: userId })
        .update({
            failed_login_count: knex.raw('CASE WHEN failed_login_count + 1 >= ? THEN 0 ELSE failed_login_count + 1 END', [maxAttempts]),
            locked_until: knex.raw("CASE WHEN failed_login_count + 1 >= ? THEN now() + make_interval(mins => ?) ELSE locked_until END", [maxAttempts, lockMinutes]),
        })
        // Bloqueada justo ahora = el contador volvió a 0 y quedó un locked_until futuro.
        .returning(['id', 'merchant_id', 'name', 'locked_until', knex.raw('(failed_login_count = 0 AND locked_until > now()) AS just_locked')]);
}

/** Incluye password_hash: solo para verificar la contraseña actual. */
export function findUserWithHash(userId) {
    return knex('users').where({ id: userId }).first('id', 'password_hash', 'session_version');
}

/**
 * Cambia la contraseña y sube session_version: todas las sesiones abiertas con
 * la contraseña anterior dejan de valer. Devuelve la versión nueva.
 */
export async function setPassword(userId, passwordHash, { mustChangePassword }, trx = knex) {
    const [row] = await trx('users')
        .where({ id: userId })
        .update({
            password_hash: passwordHash,
            must_change_password: mustChangePassword,
            session_version: trx.raw('session_version + 1'),
            updated_at: trx.fn.now(),
        })
        .returning('session_version');
    return row.session_version;
}

export function updateUserName(userId, name) {
    return knex('users').where({ id: userId }).update({ name, updated_at: knex.fn.now() });
}
