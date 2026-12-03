/** @type {import('next').NextConfig} */
const nextConfig = {
    // El paquete compartido se publica como código fuente: Next lo compila.
    transpilePackages: ['@rebono/shared'],
    // Evita que `next dev` genere apps/web/AGENTS.md en cada arranque.
    agentRules: false,
    experimental: {
        agentUpgrade: false,
    },
};

export default nextConfig;
