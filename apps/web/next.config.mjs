/** @type {import('next').NextConfig} */
const nextConfig = {
    // El paquete compartido se publica como código fuente: Next lo compila.
    transpilePackages: ['@fidelizacion/shared'],
};

export default nextConfig;
