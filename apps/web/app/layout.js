import { Bricolage_Grotesque, Onest } from 'next/font/google';
import './globals.css';

// Tipografías de la dirección A · Lima (FID-39).
const bricolage = Bricolage_Grotesque({
    subsets: ['latin'],
    weight: ['500', '700', '800'],
    variable: '--font-bricolage',
    display: 'swap',
});

const onest = Onest({
    subsets: ['latin'],
    weight: ['400', '500', '600', '700'],
    variable: '--font-onest',
    display: 'swap',
});

export const metadata = {
    title: 'Rebono',
    description: 'Tarjetas de fidelización digitales en Google Wallet y Apple Wallet',
    icons: { icon: '/brand/rebono-mark.png' },
};

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#16173d',
};

export default function RootLayout({ children }) {
    return (
        <html lang="es" className={`${bricolage.variable} ${onest.variable}`}>
            <body>{children}</body>
        </html>
    );
}
