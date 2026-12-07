'use client';

import React from 'react';
import BitcoinCandleChart from '@/components/BitcoinCandleChart';
import { WidgetProps } from '@/lib/dashboard-types';

/**
 * Bitcoin Candlestick Chart Widget (TradingView lightweight-charts)
 */
export default function BitcoinChartWidget(_props: WidgetProps) {
  return <BitcoinCandleChart height={360} />;
}
