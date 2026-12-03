import { useMemo } from 'react';
import { buildStampBannerSvg } from '@rebono/shared';
import { cn } from '@/lib/utils';

/** El mismo banner que recibe Google Wallet, dibujado en el navegador (FID-14). */
export function StampBanner({ template, backgroundColor, stampIcon, stampsRequired, filled, className }) {
    const src = useMemo(
        () =>
            `data:image/svg+xml;utf8,${encodeURIComponent(
                buildStampBannerSvg({ template, backgroundColor, stampIcon, stampsRequired, filled })
            )}`,
        [template, backgroundColor, stampIcon, stampsRequired, filled]
    );
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${filled} de ${stampsRequired} sellos`} className={cn('block h-auto w-full', className)} />;
}
