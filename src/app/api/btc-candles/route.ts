import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-helpers';

const GRANULARITY_MAP: Record<
  string,
  { cb: number; hl: string; lookbackSec: number; gtPath: string; gtAgg: number }
> = {
  '5m': { cb: 300, hl: '5m', lookbackSec: 300 * 250, gtPath: 'minute', gtAgg: 5 },
  '15m': { cb: 900, hl: '15m', lookbackSec: 900 * 250, gtPath: 'minute', gtAgg: 15 },
  '1H': { cb: 3600, hl: '1h', lookbackSec: 3600 * 250, gtPath: 'hour', gtAgg: 1 },
  '6H': { cb: 21600, hl: '4h', lookbackSec: 14400 * 250, gtPath: 'hour', gtAgg: 4 },
  '1D': { cb: 86400, hl: '1d', lookbackSec: 86400 * 250, gtPath: 'day', gtAgg: 1 },
};

// Pinned DEX pools on GeckoTerminal for non-CEX tokens (e.g. ZZZ on Robinhood Chain)
const PINNED_DEX_POOLS: Record<string, { network: string; pool: string }> = {
  ZZZ: {
    network: 'robinhood',
    pool: '0x6538e2c223ed70228114983afecbe5e69fe627e2fafdf367bdd6bdeff2ad391f',
  },
};

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

async function fetchCoinbaseCandles(symbol: string, granularity: number): Promise<Candle[] | null> {
  const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(symbol)}-USD/candles?granularity=${granularity}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'stack-machine-tracker/1.0' },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const raw: number[][] = await res.json();
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw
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
}

async function fetchHyperliquidCandles(
  symbol: string,
  interval: string,
  lookbackSec: number
): Promise<Candle[] | null> {
  const endTime = Date.now();
  const startTime = endTime - lookbackSec * 1000;
  const res = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'candleSnapshot',
      req: { coin: symbol, interval, startTime, endTime },
    }),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const raw = await res.json();
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw
    .map((c: { t: number; o: string; h: string; l: string; c: string; v: string }) => ({
      time: Math.floor(Number(c.t) / 1000),
      open: Number(c.o),
      high: Number(c.h),
      low: Number(c.l),
      close: Number(c.c),
      volume: Number(c.v),
    }))
    .sort((a, b) => a.time - b.time);
}

async function fetchGeckoTerminalCandles(
  symbol: string,
  gtPath: string,
  gtAgg: number
): Promise<Candle[] | null> {
  let target = PINNED_DEX_POOLS[symbol];

  if (!target) {
    const searchRes = await fetch(
      `https://api.geckoterminal.com/api/v2/search/pools?query=${encodeURIComponent(symbol)}`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' }
    );
    if (!searchRes.ok) return null;
    const searchJson = await searchRes.json();
    const first = (searchJson?.data || [])[0];
    if (!first?.id) return null;
    const idx = String(first.id).indexOf('_');
    if (idx <= 0) return null;
    target = {
      network: String(first.id).slice(0, idx),
      pool: String(first.id).slice(idx + 1),
    };
  }

  const url = `https://api.geckoterminal.com/api/v2/networks/${target.network}/pools/${target.pool}/ohlcv/${gtPath}?aggregate=${gtAgg}&limit=200`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const json = await res.json();
  const list: number[][] = json?.data?.attributes?.ohlcv_list || [];
  if (!Array.isArray(list) || list.length === 0) return null;

  // GeckoTerminal returns [timestamp, open, high, low, close, volume] newest-first
  return list
    .filter((row) => Array.isArray(row) && row.length >= 6)
    .map(([time, open, high, low, close, volume]) => ({
      time: Number(time),
      open: Number(open),
      high: Number(high),
      low: Number(low),
      close: Number(close),
      volume: Number(volume),
    }))
    .sort((a, b) => a.time - b.time);
}

export async function GET(request: NextRequest) {
  return withAuth(request, async () => {
    const tf = request.nextUrl.searchParams.get('tf') || '1H';
    const rawSym = (request.nextUrl.searchParams.get('symbol') || 'BTC')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const symbol = rawSym === 'CBBTC' || rawSym === 'UBTC' ? 'BTC' : rawSym || 'BTC';
    const spec = GRANULARITY_MAP[tf] ?? GRANULARITY_MAP['1H'];

    try {
      let source = 'geckoterminal';
      let candles: Candle[] | null = null;

      // If pinned DEX token (like ZZZ on Robinhood Chain), go straight to GeckoTerminal
      if (PINNED_DEX_POOLS[symbol]) {
        candles = await fetchGeckoTerminalCandles(symbol, spec.gtPath, spec.gtAgg);
      } else {
        source = 'coinbase';
        candles = await fetchCoinbaseCandles(symbol, spec.cb);

        if (!candles) {
          source = 'hyperliquid';
          candles = await fetchHyperliquidCandles(symbol, spec.hl, spec.lookbackSec);
        }

        if (!candles) {
          source = 'geckoterminal';
          candles = await fetchGeckoTerminalCandles(symbol, spec.gtPath, spec.gtAgg);
        }
      }

      if (!candles || candles.length === 0) {
        return NextResponse.json(
          { success: false, error: `No OHLC candle data found for ${symbol}` },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: {
          symbol,
          source,
          timeframe: tf,
          candles,
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Candles API error:', error);
      return NextResponse.json(
        { success: false, error: `Failed to load candles for ${symbol}` },
        { status: 500 }
      );
    }
  });
}
