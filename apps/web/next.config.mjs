/** @type {import('next').NextConfig} */
const nextConfig = {
    // El paquete compartido se publica como código fuente: Next lo compila.
    transpilePackages: ['@rebono/shared'],
    // Evita que `next dev` genere apps/web/AGENTS.md en cada arranque.
    agentRules: false,
    // Para abrir el servidor de desarrollo desde el celular con la IP del Mac
    // (p. ej. DEV_LAN_HOST=192.168.1.20 en .env.local). Sin esto Next bloquea sus recursos.
    allowedDevOrigins: process.env.DEV_LAN_HOST ? [process.env.DEV_LAN_HOST] : [],
    experimental: {
        agentUpgrade: false,
    },
};

export default nextConfig;
