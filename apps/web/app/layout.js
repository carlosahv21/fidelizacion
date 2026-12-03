export const metadata = {
    title: 'Fidelización',
    description: 'Tarjetas de fidelización digitales en Google Wallet y Apple Wallet',
};

export default function RootLayout({ children }) {
    return (
        <html lang="es">
            <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>{children}</body>
        </html>
    );
}
