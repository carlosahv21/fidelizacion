'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/hooks/use-session';
import { FullScreenLoader } from '@/components/full-screen-loader';

// "/" solo decide a dónde ir: al panel con sesión, al login sin ella.
export default function Home() {
    const router = useRouter();
    const { status } = useSession();

    useEffect(() => {
        if (status === 'authenticated') router.replace('/panel');
        else if (status === 'unauthenticated' || status === 'error') router.replace('/ingresar');
    }, [status, router]);

    return <FullScreenLoader />;
}
