'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AaveWalletPosition {
  label: string;
  address: string;
  supplied_usdc: number;
  idle_usdc: number;
  eth_gas: number;
  est_annual_yield_usd: number;
}

interface AaveBaseSnapshot {
  protocol: string;
  chain: string;
  asset: string;
  pool_address: string;
  atoken_address: string;
  supply_apy_pct: number;
  supply_apr_pct: number;
  total_supplied_usdc: number;
  total_idle_usdc: number;
  est_annual_yield_usd: number;
  wallets: AaveWalletPosition[];
}

const fmtUsd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(n);

const shortAddr = (addr: string) =>
  addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;

export default function BaseDeFiYieldPanel() {
  const [data, setData] = useState<AaveBaseSnapshot | null>(null);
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
      setData(json.data?.aave_base ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Aave v3 Base');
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
            Base DeFi · Aave v3 Yield
          </h2>
          <Badge variant="secondary" className="text-xs">
            Base (8453)
          </Badge>
          <Badge variant="outline" className="text-xs">
            Stage A · Read-Only
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={load}
          disabled={loading}
          className="size-8"
          title="Refresh Aave v3 Base yield"
        >
          <RefreshCwIcon className={cn('size-4', loading && 'animate-spin')} />
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 md:p-5">
          {error ? (
            <div className="text-sm text-destructive">
              Aave v3 Base unavailable: {error}
            </div>
          ) : !data ? (
            <div className="text-sm text-muted-foreground">
              Waiting for next HLbot Aave v3 Base snapshot...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Key Aave Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">USDC Supply APY</div>
                  <div className="text-base md:text-lg font-semibold text-emerald-500 tabular-nums">
                    {data.supply_apy_pct.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Supplied (aBasUSDC)</div>
                  <div className="text-base md:text-lg font-semibold tabular-nums">
                    {fmtUsd(data.total_supplied_usdc)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Idle Base USDC</div>
                  <div className="text-base md:text-lg font-semibold tabular-nums">
                    {fmtUsd(data.total_idle_usdc)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">Est. Annual Yield</div>
                  <div className="text-base md:text-lg font-semibold tabular-nums">
                    {fmtUsd(data.est_annual_yield_usd)}/yr
                  </div>
                </div>
              </div>

              {/* Watched Base Wallets */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3">Wallet</th>
                      <th className="py-2 pr-3">Address</th>
                      <th className="py-2 pr-3 text-right">aBasUSDC</th>
                      <th className="py-2 pr-3 text-right">Idle USDC</th>
                      <th className="py-2 text-right">Gas ETH</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.wallets.map((w) => (
                      <tr key={w.address} className="border-b border-border/50 last:border-0">
                        <td className="py-2.5 pr-3 font-medium">{w.label}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">
                          {shortAddr(w.address)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                          {fmtUsd(w.supplied_usdc)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {fmtUsd(w.idle_usdc)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-muted-foreground">
                          {w.eth_gas.toFixed(6)} ETH
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
                <span>
                  Contract: <code className="font-mono">aBasUSDC {shortAddr(data.atoken_address)}</code>
                </span>
                <span>
                  Stage B (Supply/Withdraw rebalance controls) ready to wire once funded.
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
