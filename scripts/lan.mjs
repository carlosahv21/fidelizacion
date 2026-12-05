#!/usr/bin/env node
// Pone la IP actual del Mac en la configuración local para abrir Rebono desde el
// celular en la misma red (wifi). Uso: `npm run lan` (o `npm run dev:lan`).
//
// Cambia la IP anterior por la nueva en:
//   apps/backend/.env      CORS_ORIGIN, PUBLIC_API_URL, PUBLIC_WEB_URL
//   apps/web/.env.local    NEXT_PUBLIC_API_URL, DEV_LAN_HOST
// y recuerda las IP usadas en .lan-hosts (no se versiona) para armar la lista
// del flag de Chrome, que acepta varias separadas por comas.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND_ENV = join(root, 'apps/backend/.env');
const WEB_ENV = join(root, 'apps/web/.env.local');
const HOSTS_FILE = join(root, '.lan-hosts');
const WEB_PORT = 3000;
const API_PORT = 4000;

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

/** IPv4 privada del Mac: primero la del wifi (en0), luego cualquier otra. */
function currentIp() {
    const all = networkInterfaces();
    const pick = (name) => (all[name] ?? []).find((a) => a.family === 'IPv4' && !a.internal && isPrivate(a.address))?.address;
    const preferred = pick('en0') ?? pick('en1');
    if (preferred) return preferred;
    for (const name of Object.keys(all)) {
        const ip = pick(name);
        if (ip) return ip;
    }
    return null;
}

const readEnv = (file) => {
    if (!existsSync(file)) {
        console.error(`No encontré ${file.replace(`${root}/`, '')}. Cópialo desde su .env.example primero.`);
        process.exit(1);
    }
    return readFileSync(file, 'utf8');
};

/** Pone `key=value` (lo reemplaza si existe, lo agrega al final si no). */
function setVar(text, key, value) {
    const line = `${key}=${value}`;
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    return pattern.test(text) ? text.replace(pattern, line) : `${text.replace(/\n*$/, '\n')}${line}\n`;
}

const ip = process.argv[2] ?? currentIp();
if (!ip || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    console.error('No encontré la IP del Mac en la red. ¿Estás conectado al wifi? También puedes pasarla: npm run lan -- 192.168.1.20');
    process.exit(1);
}

const web = readEnv(WEB_ENV);
const backend = readEnv(BACKEND_ENV);
const previous = web.match(/^DEV_LAN_HOST=(.*)$/m)?.[1]?.trim() || null;

// Backend: localhost siempre permitido + la IP actual.
let nextBackend = setVar(backend, 'CORS_ORIGIN', `http://localhost:${WEB_PORT},http://${ip}:${WEB_PORT}`);
nextBackend = setVar(nextBackend, 'PUBLIC_API_URL', `http://${ip}:${API_PORT}`);
nextBackend = setVar(nextBackend, 'PUBLIC_WEB_URL', `http://${ip}:${WEB_PORT}`);

let nextWeb = setVar(web, 'NEXT_PUBLIC_API_URL', `http://${ip}:${API_PORT}/api`);
nextWeb = setVar(nextWeb, 'DEV_LAN_HOST', ip);

const changed = nextBackend !== backend || nextWeb !== web;
if (changed) {
    writeFileSync(BACKEND_ENV, nextBackend);
    writeFileSync(WEB_ENV, nextWeb);
}

// Historial de IP para el flag de Chrome.
const hosts = new Set(existsSync(HOSTS_FILE) ? readFileSync(HOSTS_FILE, 'utf8').split(/\s+/).filter(Boolean) : []);
const newHost = !hosts.has(ip);
hosts.add(ip);
writeFileSync(HOSTS_FILE, `${[...hosts].join('\n')}\n`);
const flagValue = [...hosts].map((h) => `http://${h}:${WEB_PORT}`).join(',');

console.log('');
if (changed) {
    console.log(`  IP del Mac: ${ip}${previous && previous !== ip ? ` (antes ${previous})` : ''}`);
    console.log('  Actualicé apps/backend/.env y apps/web/.env.local.');
    console.log('  Si el servidor ya estaba corriendo, detenlo (Ctrl+C) y vuelve a correr npm run dev.');
} else {
    console.log(`  IP del Mac: ${ip}. La configuración ya estaba al día.`);
}
console.log('');
console.log(`  Abre en el celular:  http://${ip}:${WEB_PORT}/panel`);
console.log('');
if (newHost) {
    console.log('  Red nueva: para la cámara, en Chrome abre');
    console.log('  chrome://flags/#unsafely-treat-insecure-origin-as-secure');
    console.log('  pega esta lista completa y pulsa Reiniciar (sirve para todas tus redes):');
    console.log('');
    console.log(`  ${flagValue}`);
    console.log('');
}
