'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PerpPosition {
  coin: string;
  side: 'LONG' | 'SHORT';
  size: number;
  leverage: number;
  leverageType: string;
  entryPx: number;
  positionValueUsd: number;
  unrealizedPnlUsd: number;
  roePct: number;
  liquidationPx: number | null;
  marginUsedUsd: number;
}

interface SpotBalance {
  coin: string;
  total: number;
  hold: number;
}

interface HyperliquidSnapshot {
  address: string;
  marginAccountValueUsd: number;
  totalNotionalUsd: number;
  totalMarginUsedUsd: number;
  totalUnrealizedPnlUsd: number;
  positions: PerpPosition[];
  spotBalances: SpotBalance[];
  updatedAt: string;
}

const fmtUsd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(n);

const shortAddr = (addr: string) =>
  addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;

export default function HyperliquidPerpsPanel() {
  const [data, setData] = useState<HyperliquidSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/hyperliquid', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Hyperliquid');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg md:text-xl font-semibold">
            Hyperliquid Perps &amp; Spot
          </h2>
          {data?.address && (
            <Badge variant="outline" className="font-mono text-xs">
              {shortAddr(data.address)}
            </Badge>
          )}
          <Badge variant="secondary" className="text-xs">
            Read-Only
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={load}
          disabled={loading}
          className="size-8"
          title="Refresh Hyperliquid positions"
        >
          <RefreshCwIcon className={cn('size-4', loading && 'animate-spin')} />
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 md:p-5">
          {error ? (
            <div className="text-sm text-destructive">
              Hyperliquid unavailable: {error}
            </div>
          ) : !data ? (
            <div className="text-sm text-muted-foreground">
              Loading live Hyperliquid positions...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top summary stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Margin Equity</div>
                  <div className="text-base md:text-lg font-semibold">
                    {fmtUsd(data.marginAccountValueUsd)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Open Notional</div>
                  <div className="text-base md:text-lg font-semibold">
                    {fmtUsd(data.totalNotionalUsd)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Unrealized PnL</div>
                  <div
                    className={cn(
                      'text-base md:text-lg font-semibold',
                      data.totalUnrealizedPnlUsd >= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    )}
                  >
                    {data.totalUnrealizedPnlUsd >= 0 ? '+' : ''}
                    {fmtUsd(data.totalUnrealizedPnlUsd)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Margin Used</div>
                  <div className="text-base md:text-lg font-semibold">
                    {fmtUsd(data.totalMarginUsedUsd)}
                  </div>
                </div>
              </div>

              {/* Open Perp Positions */}
              {data.positions.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No open perpetual positions.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3">Asset</th>
                        <th className="py-2 pr-3">Side</th>
                        <th className="py-2 pr-3">Size</th>
                        <th className="py-2 pr-3">Entry</th>
                        <th className="py-2 pr-3">Value</th>
                        <th className="py-2 pr-3">Liq. Px</th>
                        <th className="py-2 text-right">uPnL / ROE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.positions.map((pos) => (
                        <tr key={pos.coin} className="border-b border-border/50 last:border-0">
                          <td className="py-2.5 pr-3 font-medium">
                            {pos.coin}{' '}
                            <span className="text-xs text-muted-foreground">
                              {pos.leverage}x
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant={pos.side === 'LONG' ? 'default' : 'destructive'}
                              className="text-[11px]"
                            >
                              {pos.side}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">{pos.size}</td>
                          <td className="py-2.5 pr-3 font-mono">
                            {fmtUsd(pos.entryPx)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {fmtUsd(pos.positionValueUsd)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                            {pos.liquidationPx !== null ? fmtUsd(pos.liquidationPx) : '—'}
                          </td>
                          <td
                            className={cn(
                              'py-2.5 text-right font-mono font-medium',
                              pos.unrealizedPnlUsd >= 0
                                ? 'text-emerald-500'
                                : 'text-rose-500'
                            )}
                          >
                            {pos.unrealizedPnlUsd >= 0 ? '+' : ''}
                            {fmtUsd(pos.unrealizedPnlUsd)}{' '}
                            <span className="text-xs opacity-80">
                              ({pos.roePct >= 0 ? '+' : ''}
                              {pos.roePct.toFixed(1)}%)
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Hyperliquid Spot Balances */}
              {data.spotBalances.length > 0 && (
                <div className="pt-2 border-t border-border/60">
                  <div className="text-xs text-muted-foreground mb-2">
                    Hyperliquid Spot Balances (separate from 1 BTC spot goal)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.spotBalances.map((b) => (
                      <Badge key={b.coin} variant="outline" className="font-mono text-xs py-1">
                        {b.coin}:{' '}
                        {b.total >= 100
                          ? b.total.toLocaleString('en-US', { maximumFractionDigits: 2 })
                          : b.total.toLocaleString('en-US', { maximumFractionDigits: 6 })}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
