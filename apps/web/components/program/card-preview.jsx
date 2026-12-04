import { MerchantAvatar } from '@/components/panel/merchant-avatar';
import { readableTextOn } from '@/lib/session-context';
import { StampBanner } from './stamp-banner';

// QR de ejemplo: patrón fijo, no codifica nada.
const QR_CELLS = '1111111010111111100000101010000011011101001101110110111010111011101101110100011011100000101100000111111101010111111100000000101000000011101011101100110101100100110010110101101000110000010101101111111110100101011000001010011100110111010110010111011101001100100110111010110011011000001011101010011111111011010110101';

function SampleQr() {
    const size = 17;
    return (
        <svg viewBox={`0 0 ${size} ${size}`} className="size-24" shapeRendering="crispEdges" aria-label="QR de ejemplo">
            <rect width={size} height={size} fill="#fff" />
            {Array.from(QR_CELLS.slice(0, size * size)).map((c, i) =>
                c === '1' ? <rect key={i} x={i % size} y={Math.floor(i / size)} width="1" height="1" fill="#16173D" /> : null
            )}
        </svg>
    );
}

/** Vista previa en vivo de la tarjeta, estilo Wallet (FID-14). El detalle del pase es CardDetailsPreview (FID-15). */
export function CardPreview({ merchant, values, filled, hideQr = false }) {
    const bg = /^#[0-9A-Fa-f]{6}$/.test(values.backgroundColor || '') ? values.backgroundColor : '#6A4CE0';
    const fg = readableTextOn(bg);
    const required = Number(values.stampsRequired) || 0;
    const shown = Math.min(filled, required);

    return (
        <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[22px] shadow-[0_18px_40px_rgba(22,23,61,0.25)]" style={{ backgroundColor: bg, color: fg }}>
            <div className="flex items-center gap-2.5 px-4 pt-4">
                <MerchantAvatar name={merchant.name} logoUrl={merchant.logoUrl} brandColor={merchant.brandColor} className="size-8 rounded-full ring-2 ring-white/70" />
                <span className="truncate text-sm font-semibold">{merchant.name}</span>
            </div>
            <div className="px-4 pt-2 pb-3 font-display text-[26px] leading-tight font-extrabold break-words">
                {values.name || 'Nombre del programa'}
            </div>
            <StampBanner
                template={values.template}
                backgroundColor={bg}
                stampIcon={values.stampIcon}
                stampsRequired={required || 1}
                filled={shown}
            />
            <div className="grid grid-cols-2 gap-3 px-4 pt-3 text-xs">
                <div>
                    <div className="opacity-75">Sellos</div>
                    <div className="text-base font-bold">
                        {required > 0 && shown >= required ? '¡Premio listo!' : `${shown} de ${required || '—'}`}
                    </div>
                </div>
                <div>
                    <div className="opacity-75">Premio</div>
                    <div className="text-sm font-semibold break-words">{values.rewardDescription || '—'}</div>
                </div>
            </div>
            {hideQr ? (
                <div className="pb-4" />
            ) : (
                <div className="flex flex-col items-center gap-1.5 px-4 pt-4 pb-5">
                    <div className="rounded-lg bg-white p-1.5">
                        <SampleQr />
                    </div>
                    <span className="text-[11px] opacity-75">QR de ejemplo</span>
                </div>
            )}
        </div>
    );
}
