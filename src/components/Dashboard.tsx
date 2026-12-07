'use client';

import React from 'react';
import DashboardGrid from './dashboard/DashboardGrid';
import HyperliquidPerpsPanel from './HyperliquidPerpsPanel';

export default function Dashboard() {
  return (
    <div>
      <DashboardGrid />
      <div className="px-4 md:px-6 pb-6">
        <HyperliquidPerpsPanel />
      </div>
    </div>
  );
}
