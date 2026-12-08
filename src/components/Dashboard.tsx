'use client';

import React from 'react';
import DashboardGrid from './dashboard/DashboardGrid';
import AllAssetsPortfolioPanel from './AllAssetsPortfolioPanel';
import HyperliquidPerpsPanel from './HyperliquidPerpsPanel';
import BaseDeFiYieldPanel from './BaseDeFiYieldPanel';

export default function Dashboard() {
  return (
    <div>
      <DashboardGrid />
      <div className="px-4 md:px-6 pb-6">
        <AllAssetsPortfolioPanel />
        <HyperliquidPerpsPanel />
        <BaseDeFiYieldPanel />
      </div>
    </div>
  );
}
