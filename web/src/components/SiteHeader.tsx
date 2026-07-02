"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";

export function SiteHeader() {
  return (
    <header className="mb-10 flex items-center justify-between">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-emerald-500">DAM</p>
        <p className="text-sm text-zinc-500">Safe Yield USDC · Base</p>
      </div>
      <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" />
    </header>
  );
}
