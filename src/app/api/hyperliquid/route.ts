import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-helpers';

const HYPERLIQUID_INFO_URL = 'https://api.hyperliquid.xyz/info';
const DEFAULT_HL_ADDRESS = '0x346722792695d7ebf7a3d895afa33eb772ec855d';

interface HLAssetPosition {
  position?: {
    coin?: string;
    szi?: string;
    leverage?: { type?: string; value?: number };
    entryPx?: string;
    positionValue?: string;
    unrealizedPnl?: string;
    returnOnEquity?: string;
    liquidationPx?: string | null;
    marginUsed?: string;
  };
}

interface HLSpotBalance {
  coin?: string;
  total?: string;
  hold?: string;
}

export async function GET(request: NextRequest) {
  return withAuth(request, async () => {
    const address =
      request.nextUrl.searchParams.get('address')?.trim() ||
      process.env.HYPERLIQUID_ADDRESS?.trim() ||
      DEFAULT_HL_ADDRESS;

    try {
      const [perpRes, spotRes] = await Promise.all([
        fetch(HYPERLIQUID_INFO_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'clearinghouseState', user: address }),
          cache: 'no-store',
        }),
        fetch(HYPERLIQUID_INFO_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'spotClearinghouseState', user: address }),
          cache: 'no-store',
        }),
      ]);

      if (!perpRes.ok || !spotRes.ok) {
        return NextResponse.json(
          {
            success: false,
            error: `Hyperliquid API returned ${perpRes.status}/${spotRes.status}`,
          },
          { status: 502 }
        );
      }

      const perpData = await perpRes.json();
      const spotData = await spotRes.json();

      const marginSummary = perpData?.marginSummary ?? {};
      const marginAccountValueUsd = Number(marginSummary.accountValue ?? 0);
      const totalNotionalUsd = Number(marginSummary.totalNtlPos ?? 0);
      const totalMarginUsedUsd = Number(marginSummary.totalMarginUsed ?? 0);

      const positions = ((perpData?.assetPositions ?? []) as HLAssetPosition[])
        .map((item) => {
          const p = item.position ?? {};
          const rawSize = Number(p.szi ?? 0);
          if (!rawSize) return null;
          return {
            coin: String(p.coin ?? ''),
            side: rawSize > 0 ? 'LONG' : 'SHORT',
            size: Math.abs(rawSize),
            leverage: Number(p.leverage?.value ?? 1),
            leverageType: String(p.leverage?.type ?? 'cross'),
            entryPx: Number(p.entryPx ?? 0),
            positionValueUsd: Number(p.positionValue ?? 0),
            unrealizedPnlUsd: Number(p.unrealizedPnl ?? 0),
            roePct: Number(p.returnOnEquity ?? 0) * 100,
            liquidationPx: p.liquidationPx ? Number(p.liquidationPx) : null,
            marginUsedUsd: Number(p.marginUsed ?? 0),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const totalUnrealizedPnlUsd = positions.reduce(
        (acc, p) => acc + p.unrealizedPnlUsd,
        0
      );

      const spotBalances = ((spotData?.balances ?? []) as HLSpotBalance[])
        .map((b) => ({
          coin: String(b.coin ?? ''),
          total: Number(b.total ?? 0),
          hold: Number(b.hold ?? 0),
        }))
        .filter((b) => b.total > 0);

      return NextResponse.json({
        success: true,
        data: {
          address,
          marginAccountValueUsd,
          totalNotionalUsd,
          totalMarginUsedUsd,
          totalUnrealizedPnlUsd,
          positions,
          spotBalances,
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Hyperliquid API error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch Hyperliquid data' },
        { status: 500 }
      );
    }
  });
}
