import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-helpers';

const GRANULARITY_MAP: Record<string, number> = {
  '5m': 300,
  '15m': 900,
  '1H': 3600,
  '6H': 21600,
  '1D': 86400,
};

export async function GET(request: NextRequest) {
  return withAuth(request, async () => {
    const tf = request.nextUrl.searchParams.get('tf') || '1H';
    const granularity = GRANULARITY_MAP[tf] ?? 3600;

    try {
      const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${granularity}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'stack-machine-tracker/1.0',
        },
        cache: 'no-store',
      });

      if (!res.ok) {
        return NextResponse.json(
          { success: false, error: `Coinbase candles returned ${res.status}` },
          { status: 502 }
        );
      }

      // Coinbase returns [time, low, high, open, close, volume] newest-first
      const raw: number[][] = await res.json();
      const candles = raw
        .filter((row) => Array.isArray(row) && row.length >= 6)
        .map(([time, low, high, open, close, volume]) => ({
          time,
          open,
          high,
          low,
          close,
          volume,
        }))
        .sort((a, b) => a.time - b.time);

      return NextResponse.json({
        success: true,
        data: {
          timeframe: tf,
          granularity,
          candles,
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('BTC candles API error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to load BTC candles' },
        { status: 500 }
      );
    }
  });
}
