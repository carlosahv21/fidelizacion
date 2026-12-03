import './globals.css';

export const metadata = {
    title: 'Rebono',
    description: 'Tarjetas de fidelización digitales en Google Wallet y Apple Wallet',
    icons: { icon: '/brand/logo-placeholder.png' },
};

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#6b00dc',
};

export default function RootLayout({ children }) {
    return (
        <html lang="es">
            <body className="font-sans">{children}</body>
        </html>
    );
}
