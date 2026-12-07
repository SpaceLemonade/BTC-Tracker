'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type Timeframe = '5m' | '15m' | '1H' | '6H' | '1D';
const TIMEFRAMES: Timeframe[] = ['5m', '15m', '1H', '6H', '1D'];
const STABLES = new Set(['USD', 'USDC', 'USDT', 'DAI', 'USDS', 'PYUSD']);

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface BitcoinCandleChartProps {
  height?: number;
  headerLeft?: React.ReactNode;
}

const fmtPrice = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: n < 0.1 ? 6 : n < 10 ? 4 : 2,
    maximumFractionDigits: n < 0.1 ? 6 : n < 10 ? 4 : 2,
  }).format(n);

export default function BitcoinCandleChart({
  height = 360,
  headerLeft,
}: BitcoinCandleChartProps) {
  const [symbol, setSymbol] = useState<string>('BTC');
  const [availableSymbols, setAvailableSymbols] = useState<string[]>(['BTC', 'ETH', 'HYPE']);
  const [timeframe, setTimeframe] = useState<Timeframe>('1H');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [hovered, setHovered] = useState<Candle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const candlesMapRef = useRef<Map<number, Candle>>(new Map());

  // Dynamically populate asset selector from user's held assets
  useEffect(() => {
    let active = true;
    fetch('/api/all-assets', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.success || !Array.isArray(json.data?.holdings)) return;
        const set = new Set<string>(['BTC']);
        for (const h of json.data.holdings) {
          const sym = String(h.symbol || '').split(' ')[0].toUpperCase();
          if (!sym || STABLES.has(sym)) continue;
          set.add(sym === 'CBBTC' || sym === 'UBTC' ? 'BTC' : sym);
        }
        set.add('ETH');
        set.add('HYPE');
        setAvailableSymbols(Array.from(set));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchCandles = useCallback(async (sym: string, tf: Timeframe) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/btc-candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const list: Candle[] = json.data.candles || [];
      setCandles(list);
      const map = new Map<number, Candle>();
      for (const c of list) map.set(c.time, c);
      candlesMapRef.current = map;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load candles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCandles(symbol, timeframe);
    const interval = setInterval(() => fetchCandles(symbol, timeframe), 60_000);
    return () => clearInterval(interval);
  }, [symbol, timeframe, fetchCandles]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth || 600,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: 'rgba(255, 255, 255, 0.25)' },
        horzLine: { color: 'rgba(255, 255, 255, 0.25)' },
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      const match = candlesMapRef.current.get(Number(param.time));
      setHovered(match ?? null);
    });

    chartRef.current = chart;
    seriesRef.current = series;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [height]);

  useEffect(() => {
    if (!seriesRef.current) return;
    if (candles.length === 0) {
      seriesRef.current.setData([]);
      return;
    }
    const lastPrice = candles[candles.length - 1].close;
    const precision = lastPrice < 0.1 ? 6 : lastPrice < 10 ? 4 : 2;
    const minMove = Number((10 ** -precision).toFixed(precision));
    seriesRef.current.applyOptions({
      priceFormat: { type: 'price', precision, minMove },
    });
    seriesRef.current.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );
    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  const active = hovered ?? (candles.length > 0 ? candles[candles.length - 1] : null);
  const isUp = active ? active.close >= active.open : true;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {headerLeft ?? (
              <div className="flex items-baseline gap-3">
                <h2 className="text-lg md:text-xl font-semibold">{symbol}-USD</h2>
                {active && (
                  <span className="text-xl font-bold tabular-nums">
                    {fmtPrice(active.close)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col items-start sm:items-end gap-2">
            {/* Asset switcher */}
            <div className="flex items-center gap-1 flex-wrap">
              {availableSymbols.map((sym) => (
                <Button
                  key={sym}
                  size="sm"
                  variant={symbol === sym ? 'default' : 'secondary'}
                  onClick={() => setSymbol(sym)}
                  className="h-7 px-2.5 text-xs font-mono"
                >
                  {sym}
                </Button>
              ))}
            </div>
            {/* Timeframe switcher */}
            <div className="flex items-center gap-1 flex-wrap">
              {TIMEFRAMES.map((tf) => (
                <Button
                  key={tf}
                  size="sm"
                  variant={timeframe === tf ? 'default' : 'outline'}
                  onClick={() => setTimeframe(tf)}
                  className="h-7 px-2.5 text-xs font-mono"
                >
                  {tf}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => fetchCandles(symbol, timeframe)}
                disabled={loading}
                className="size-7 ml-1"
                title="Refresh candles"
              >
                <RefreshCwIcon className={cn('size-3.5', loading && 'animate-spin')} />
              </Button>
            </div>
          </div>
        </div>

        {/* Live OHLC readout bar */}
        {active && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-xs font-mono text-muted-foreground">
            <span className="font-semibold text-foreground">{symbol}-USD · {timeframe}</span>
            <span>O <strong className="text-foreground">{fmtPrice(active.open)}</strong></span>
            <span>H <strong className="text-emerald-500">{fmtPrice(active.high)}</strong></span>
            <span>L <strong className="text-rose-500">{fmtPrice(active.low)}</strong></span>
            <span>
              C{' '}
              <strong className={isUp ? 'text-emerald-500' : 'text-rose-500'}>
                {fmtPrice(active.close)}
              </strong>
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-1 pb-4">
        {error ? (
          <div className="text-sm text-destructive py-8 text-center">
            Candle chart unavailable: {error}
          </div>
        ) : (
          <div ref={containerRef} className="w-full" style={{ height }} />
        )}
      </CardContent>
    </Card>
  );
}
