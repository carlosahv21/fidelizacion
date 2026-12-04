// scripts/seedDev.js — datos de prueba para desarrollo (npm run seed:dev).
// Crea dos comercios (A y B) con dueño, empleado, programa, clientes, tarjetas
// y un movimiento cada uno. Es idempotente: si un comercio ya existe (por slug)
// no lo duplica, solo muestra sus ids.
// La misma persona (mismo teléfono) aparece en ambos comercios como dos
// clientes distintos: así se ve que los clientes están separados por comercio.
import bcrypt from 'bcryptjs';
import knex from '#config/knex.js';

if (process.env.NODE_ENV === 'production') {
    console.error('🛑 seed:dev no se ejecuta en producción.');
    process.exit(1);
}

const SHARED_PHONE = '3000000000';

// Contraseña de desarrollo de los usuarios demo (FID-11). Solo para local.
const DEV_PASSWORD = 'Rebono2026!';

const MERCHANTS = [
    {
        slug: 'cafeteria-demo-a',
        name: 'Cafetería Demo A',
        owner: { name: 'Dueña Cafetería', email: 'dueno.a@demo.local' },
        staff: { name: 'Empleado Cafetería', email: 'empleado.a@demo.local' },
        program: { name: 'Café gratis', stamps_required: 10, reward_description: 'Un café americano gratis', background_color: '#4B2E1E', template: 'cafeteria', stamp_icon: 'taza', stamp_mode: 'purchase', max_stamps_per_day: 5, reward_expiry_days: 30 },
        customers: [
            { name: 'Ana Pérez', phone: SHARED_PHONE, birth_date: '1990-05-14', stamps: 3 },
            { name: 'Luis Gómez', phone: '3001111111', birth_date: null, stamps: 7 },
        ],
    },
    {
        slug: 'barberia-demo-b',
        name: 'Barbería Demo B',
        owner: { name: 'Dueño Barbería', email: 'dueno.b@demo.local' },
        staff: { name: 'Empleado Barbería', email: 'empleado.b@demo.local' },
        program: { name: 'Corte gratis', stamps_required: 6, reward_description: 'Un corte de cabello gratis', background_color: '#1C2833', template: 'barberia', stamp_icon: 'tijera', stamp_mode: 'visit', max_stamps_per_day: 1, reward_expiry_days: 30 },
        customers: [
            { name: 'Ana Pérez', phone: SHARED_PHONE, birth_date: null, stamps: 1 },
            { name: 'Carlos Ruiz', phone: '3002222222', birth_date: '1985-11-02', stamps: 4 },
        ],
    },
];

async function seedMerchant(trx, def) {
    const existing = await trx('merchants').where({ slug: def.slug }).first('id', 'name');
    if (existing) return { ...existing, created: false };

    const [merchant] = await trx('merchants').insert({ name: def.name, slug: def.slug }).returning(['id', 'name']);

    const [owner] = await trx('users')
        .insert({ merchant_id: merchant.id, role: 'owner', ...def.owner })
        .returning('id');
    await trx('users').insert({ merchant_id: merchant.id, role: 'staff', ...def.staff });

    const [program] = await trx('loyalty_programs')
        .insert({ merchant_id: merchant.id, ...def.program })
        .returning('id');

    for (const c of def.customers) {
        const [customer] = await trx('customers')
            .insert({ merchant_id: merchant.id, name: c.name, phone: c.phone, birth_date: c.birth_date })
            .returning('id');

        const [card] = await trx('cards')
            .insert({ merchant_id: merchant.id, customer_id: customer.id, program_id: program.id, current_stamps: c.stamps })
            .returning('id');

        await trx('card_transactions').insert({
            merchant_id: merchant.id,
            card_id: card.id,
            type: 'stamp',
            quantity: c.stamps,
            user_id: owner.id,
            note: 'Datos de prueba (seed:dev)',
            // Ayer: así no cuentan para el límite diario de hoy (FID-15).
            created_at: trx.raw("now() - interval '1 day'"),
        });
    }

    return { ...merchant, created: true };
}

/** Asigna DEV_PASSWORD a los usuarios demo que aún no tienen contraseña. */
async function setDevPasswords(trx) {
    const emails = MERCHANTS.flatMap((m) => [m.owner.email, m.staff.email]);
    const hash = await bcrypt.hash(DEV_PASSWORD, 12);
    return trx('users').whereIn('email', emails).whereNull('password_hash').update({ password_hash: hash });
}

async function run() {
    try {
        const results = await knex.transaction(async (trx) => {
            const out = [];
            for (const def of MERCHANTS) out.push(await seedMerchant(trx, def));
            await setDevPasswords(trx);
            return out;
        });

        console.log('\n✅ Datos de prueba listos. Usuarios para iniciar sesión:\n');
        results.forEach((m, i) => {
            const def = MERCHANTS[i];
            console.log(`   ${m.name}${m.created ? '' : ' (ya existía)'}`);
            console.log(`     Dueño:    ${def.owner.email}`);
            console.log(`     Empleado: ${def.staff.email}\n`);
        });
        console.log(`   Contraseña de todos: ${DEV_PASSWORD}\n`);
    } catch (err) {
        console.error('❌ Error en seed:dev:', err.message);
        process.exitCode = 1;
    } finally {
        await knex.destroy();
    }
}

run();
