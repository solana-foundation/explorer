import { getFeatureInfo } from '@entities/feature-gate/server';
import { BaseFeatureGateImage, isFeatureGateOgEnabled } from '@features/feature-gate/server';
import { IMAGE_SIZE } from '@shared/lib/og/image-size';
import { isAddress } from '@solana/kit';
import { ImageResponse } from 'next/og';
import { type NextRequest, NextResponse } from 'next/server';

import { Logger } from '@/app/shared/lib/logger';

const CACHE_DURATION = 24 * 60 * 60; // 24 hours — feature gate data rarely changes
const CACHE_HEADERS = {
    'Cache-Control': `public, max-age=${CACHE_DURATION}, s-maxage=${CACHE_DURATION}, stale-while-revalidate=60`,
};

type Props = Readonly<{
    params: Promise<{ address: string }>;
}>;

export async function GET(_request: NextRequest, props: Props) {
    const { address } = await props.params;

    if (!isFeatureGateOgEnabled()) return new NextResponse('Not Found', { status: 404 });
    if (!address || !isAddress(address)) return new NextResponse('Invalid address', { status: 400 });

    const feature = getFeatureInfo(address);
    if (!feature) return new NextResponse('Feature not found', { status: 404 });

    try {
        const imageResponse = new ImageResponse(<BaseFeatureGateImage title={feature.title} simds={feature.simds} />, {
            ...IMAGE_SIZE,
        });
        const imageBuffer = await imageResponse.arrayBuffer();

        return new NextResponse(imageBuffer, {
            headers: { ...CACHE_HEADERS, 'Content-Type': 'image/png' },
        });
    } catch (e) {
        Logger.error(new Error('[og:feature-gate] Failed to generate image', { cause: e }), {
            sentry: true,
            sentryExtras: { address },
        });
        return new NextResponse('Failed to process request', { status: 500 });
    }
}
