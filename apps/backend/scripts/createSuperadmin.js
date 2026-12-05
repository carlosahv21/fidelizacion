// scripts/createSuperadmin.js — crea un superadministrador (FID-35).
//   npm run superadmin
// Pide correo, nombre y contraseña (la contraseña no se ve al escribirla).
// No hay registro público de superadmins: solo este comando. Se puede correr
// otra vez para crear otro; rechaza correos que ya existen.
import readline from 'readline';
import bcrypt from 'bcryptjs';
import 'dotenv/config';
import knex from '#config/knex.js';
import { PASSWORD_MAX, PASSWORD_MIN, ROLES } from '@rebono/shared';
import { BCRYPT_ROUNDS } from '#domains/auth/auth.service.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ask(question, { hidden = false } = {}) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        if (hidden) {
            // No repite lo que se escribe (solo la pregunta).
            rl._writeToOutput = (chunk) => {
                if (chunk.includes(question)) rl.output.write(chunk);
            };
        }
        rl.question(question, (answer) => {
            rl.close();
            if (hidden) process.stdout.write('\n');
            resolve(answer);
        });
    });
}

async function main() {
    console.log('\nCrear superadministrador de Rebono\n');

    const email = (await ask('Correo: ')).trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 255) throw new Error('Correo no válido.');
    const exists = await knex('users').whereRaw('LOWER(email) = ?', [email]).first('id');
    if (exists) throw new Error('Ya existe un usuario con ese correo.');

    const name = (await ask('Nombre: ')).trim();
    if (name.length < 2 || name.length > 120) throw new Error('El nombre debe tener entre 2 y 120 caracteres.');

    const password = await ask(`Contraseña (mínimo ${PASSWORD_MIN} caracteres): `, { hidden: true });
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        throw new Error(`La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`);
    }
    const again = await ask('Repite la contraseña: ', { hidden: true });
    if (again !== password) throw new Error('Las contraseñas no coinciden.');

    await knex('users').insert({
        merchant_id: null,
        role: ROLES.SUPERADMIN,
        name,
        email,
        password_hash: await bcrypt.hash(password, BCRYPT_ROUNDS),
        must_change_password: false,
    });

    console.log(`\nListo. Entra en /ingresar con ${email}: te llevará a /admin.\n`);
}

main()
    .catch((err) => {
        console.error(`\nNo se creó el superadmin: ${err.message}\n`);
        process.exitCode = 1;
    })
    .finally(() => knex.destroy());
