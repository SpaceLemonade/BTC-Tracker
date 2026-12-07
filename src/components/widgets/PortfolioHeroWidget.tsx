'use client';

import React, { useEffect, useState } from 'react';
import BitcoinCandleChart from '@/components/BitcoinCandleChart';
import { WidgetProps } from '@/lib/dashboard-types';
import { formatCurrency } from '@/lib/theme';
import { usePortfolioMetrics } from '@/hooks/use-portfolio-metrics';
import { useCountUp } from '@/hooks/use-count-up';
import { cn } from '@/lib/utils';
import { useBtcUnit } from '@/hooks/use-btc-unit';

/**
 * Portfolio Hero Widget
 * Headline shows total All-Assets crypto equity (Coinbase + Hyperliquid + EVM),
 * paired with a dedicated 1 BTC Goal counter and multi-asset candlestick chart.
 */
export default function PortfolioHeroWidget(_props: WidgetProps) {
  const { formatBtc } = useBtcUnit();
  const { metrics, currency, rate } = usePortfolioMetrics();
  const [allAssetsTotalUsd, setAllAssetsTotalUsd] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch('/api/all-assets', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (active && json?.success && typeof json.data?.total_value_usd === 'number') {
            setAllAssetsTotalUsd(json.data.total_value_usd);
          }
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const headlineTarget =
    allAssetsTotalUsd !== null
      ? allAssetsTotalUsd * rate
      : metrics
      ? metrics.portfolioValue * rate
      : 0;
  const value = useCountUp(headlineTarget);

  const btcTotal = metrics?.totalBtc ?? 0;
  const goalPct = (btcTotal / 1.0) * 100;
  const pnl = (metrics?.totalPnL ?? 0) * rate;
  const roi = metrics?.roi ?? 0;
  const isUp = pnl >= 0;

  const header = (
    <div className="flex flex-col gap-2.5 min-w-0">
      <span className="text-[15px] font-semibold text-muted-foreground">
        {allAssetsTotalUsd !== null ? 'Total Crypto Portfolio (All Assets)' : 'Your portfolio'}
      </span>
      <span className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-[-0.04em] leading-none tabular-nums">
        {metrics || allAssetsTotalUsd !== null ? (
          formatCurrency(value, currency)
        ) : (
          <span className="inline-block h-12 w-72 max-w-full rounded-2xl bg-secondary animate-pulse" />
        )}
      </span>
      {metrics && (
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 px-3 py-1 text-xs sm:text-sm font-bold tabular-nums">
            1 BTC Goal: {formatBtc(btcTotal)} ({goalPct.toFixed(2)}%)
          </span>
          <span
            className={cn(
              'rounded-full px-3 py-1 text-xs sm:text-sm font-bold',
              isUp ? 'bg-tint-green text-tint-green-fg' : 'bg-tint-red text-tint-red-fg'
            )}
          >
            BTC {isUp ? '+' : '-'}
            {formatCurrency(Math.abs(pnl), currency)} ({isUp ? '+' : '-'}
            {Math.abs(roi).toFixed(2)}%)
          </span>
        </div>
      )}
    </div>
  );

  return <BitcoinCandleChart headerLeft={header} height={360} />;
}
