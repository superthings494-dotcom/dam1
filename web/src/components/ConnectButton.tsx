"use client";

import { ConnectButton as RainbowConnect } from "@rainbow-me/rainbowkit";

/** @deprecated Use RainbowKit ConnectButton via SiteHeader. Kept for legacy imports. */
export function ConnectButton() {
  return <RainbowConnect showBalance={false} chainStatus="icon" accountStatus="address" />;
}
