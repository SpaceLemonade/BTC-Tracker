'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AssetHolding {
  venue: string;
  chain: string;
  symbol: string;
  balance: number;
  price_usd: number;
  value_usd: number;
  kind: string;
}

interface AllAssetsSnapshot {
  total_value_usd: number;
  min_usd_threshold: number;
  holdings: AssetHolding[];
  by_venue_usd: Record<string, number>;
  updated_at: string;
}

const fmtUsd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(n);

export default function AllAssetsPortfolioPanel() {
  const [data, setData] = useState<AllAssetsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/all-assets', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load all-assets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-lg md:text-xl font-semibold">
            All-Assets Crypto Portfolio
          </h2>
          <Badge variant="secondary" className="text-xs">
            &ge; ${data?.min_usd_threshold ?? 5}
          </Badge>
          {data && (
            <Badge variant="outline" className="font-mono text-xs">
              {data.holdings.length} assets
            </Badge>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={load}
          disabled={loading}
          className="size-8"
          title="Refresh all-assets portfolio"
        >
          <RefreshCwIcon className={cn('size-4', loading && 'animate-spin')} />
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 md:p-5">
          {error ? (
            <div className="text-sm text-destructive">
              All-Assets snapshot unavailable: {error}
            </div>
          ) : !data ? (
            <div className="text-sm text-muted-foreground">
              Loading unified crypto portfolio...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Total Net Worth & Venue Breakdown */}
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-3 border-b border-border/60">
                <div>
                  <div className="text-xs text-muted-foreground">
                    Total Crypto Net Worth (All Venues &amp; Chains)
                  </div>
                  <div className="text-3xl md:text-4xl font-extrabold tracking-tight tabular-nums">
                    {fmtUsd(data.total_value_usd)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(data.by_venue_usd).map(([venue, usd]) => (
                    <Badge key={venue} variant="outline" className="font-mono text-xs py-1">
                      {venue}: {fmtUsd(usd)}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Asset Breakdown Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3">Asset</th>
                      <th className="py-2 pr-3">Venue / Chain</th>
                      <th className="py-2 pr-3 text-right">Balance</th>
                      <th className="py-2 pr-3 text-right">Price</th>
                      <th className="py-2 pr-3 text-right">Value</th>
                      <th className="py-2 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.holdings.map((h, idx) => {
                      const pct =
                        data.total_value_usd > 0
                          ? (h.value_usd / data.total_value_usd) * 100
                          : 0;
                      return (
                        <tr
                          key={`${h.chain}-${h.symbol}-${idx}`}
                          className="border-b border-border/50 last:border-0"
                        >
                          <td className="py-2.5 pr-3 font-medium">{h.symbol}</td>
                          <td className="py-2.5 pr-3">
                            <Badge variant="secondary" className="text-[11px]">
                              {h.chain}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {h.balance >= 100
                              ? h.balance.toLocaleString('en-US', { maximumFractionDigits: 2 })
                              : h.balance.toLocaleString('en-US', { maximumFractionDigits: 6 })}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-muted-foreground">
                            {fmtUsd(h.price_usd)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                            {fmtUsd(h.value_usd)}
                          </td>
                          <td className="py-2 text-right font-mono text-xs text-muted-foreground">
                            {pct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="text-[11px] text-muted-foreground text-right">
                Last synced from HLbot companion: {new Date(data.updated_at).toLocaleTimeString()}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
