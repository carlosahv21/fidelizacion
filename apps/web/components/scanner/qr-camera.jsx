'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraOff, Loader2 } from 'lucide-react';

const SCAN_EVERY_MS = 200;

/**
 * Lector de QR con la cámara (FID-21). Usa el lector nativo del navegador
 * (BarcodeDetector: Chrome en Android y Mac) y, si no existe (Safari), la
 * librería jsqr, que se descarga solo en ese caso.
 *
 * `active`: con false la cámara se apaga (ahorra batería mientras se atiende al cliente).
 * `onDetect(text)`: se llama una vez por lectura; el padre decide cuándo reactivarla.
 */
export function QrCamera({ active, onDetect }) {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const detectRef = useRef(onDetect);
    const [status, setStatus] = useState('starting'); // starting | scanning | unsupported | denied | error
    const [message, setMessage] = useState(null);

    detectRef.current = onDetect;

    useEffect(() => {
        if (!active) return undefined;

        if (typeof window === 'undefined' || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
            setStatus('unsupported');
            return undefined;
        }

        let stream;
        let timer;
        let stopped = false;

        const start = async () => {
            setStatus('starting');
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
                    audio: false,
                });
                if (stopped) return;
                const video = videoRef.current;
                video.srcObject = stream;
                await video.play();

                let detect;
                if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
                    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
                    detect = async () => (await detector.detect(video))[0]?.rawValue ?? null;
                } else {
                    const { default: jsQR } = await import('jsqr');
                    const canvas = canvasRef.current;
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    detect = async () => {
                        const w = video.videoWidth;
                        const h = video.videoHeight;
                        if (!w || !h) return null;
                        // Se lee una versión reducida: suficiente para el QR y más rápido.
                        const scale = Math.min(1, 640 / w);
                        canvas.width = Math.round(w * scale);
                        canvas.height = Math.round(h * scale);
                        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
                        return jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
                    };
                }

                setStatus('scanning');
                const loop = async () => {
                    if (stopped) return;
                    try {
                        const value = await detect();
                        if (value && !stopped) {
                            if (navigator.vibrate) navigator.vibrate(60);
                            detectRef.current(value);
                            return; // el padre apaga la cámara (active = false) o vuelve a montarla
                        }
                    } catch {
                        // Un cuadro que no se pudo leer: se intenta con el siguiente.
                    }
                    timer = setTimeout(loop, SCAN_EVERY_MS);
                };
                loop();
            } catch (err) {
                if (stopped) return;
                if (err?.name === 'NotAllowedError') {
                    setStatus('denied');
                } else {
                    setStatus('error');
                    setMessage(err?.message || null);
                }
            }
        };

        start();
        return () => {
            stopped = true;
            clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, [active]);

    if (status === 'unsupported' || status === 'denied' || status === 'error') {
        const text = {
            unsupported: 'La cámara solo funciona en páginas seguras (https). Escribe el código de la tarjeta o busca al cliente.',
            denied: 'No hay permiso para usar la cámara. Actívalo en el navegador o escribe el código de la tarjeta.',
            error: `No se pudo abrir la cámara${message ? ` (${message})` : ''}. Escribe el código o busca al cliente.`,
        }[status];
        return (
            <div className="grid aspect-square w-full place-items-center rounded-2xl border border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                <div className="grid justify-items-center gap-2">
                    <CameraOff className="size-8 opacity-60" aria-hidden />
                    {text}
                </div>
            </div>
        );
    }

    return (
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-navy">
            <video ref={videoRef} playsInline muted className="size-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            {/* Marco guía */}
            <div className="pointer-events-none absolute inset-[18%] rounded-3xl border-4 border-white/85 shadow-[0_0_0_9999px_rgba(22,23,61,0.35)]" />
            {status === 'starting' && (
                <div className="absolute inset-0 grid place-items-center text-white">
                    <Loader2 className="size-7 animate-spin" aria-label="Abriendo la cámara" />
                </div>
            )}
            {status === 'scanning' && (
                <p className="absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white drop-shadow">Apunta al QR de la tarjeta del cliente</p>
            )}
        </div>
    );
}
