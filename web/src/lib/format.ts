import { format as dnumFormat, multiply } from "dnum";

/** Format a token amount as USD (default 6 decimals, e.g. USDC). */
export function formatUsd(value: bigint, decimals = 6, maxFractionDigits = 2): string {
  return `$${dnumFormat([value, decimals], { digits: maxFractionDigits, trailingZeros: false })}`;
}

/** Compact USD for tables (e.g. $1.23M). Full value via title/tooltip. */
export function formatUsdCompact(value: bigint, decimals = 6): string {
  const divisor = 10n ** BigInt(decimals);
  const whole = value / divisor;
  const n = Number(whole);
  if (!Number.isFinite(n)) return formatUsd(value, decimals);
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(2)}K`;
  return formatUsd(value, decimals);
}

/** Format a fixed-decimal token amount with symbol. */
export function formatToken(
  value: bigint,
  decimals: number,
  symbol: string,
  maxFractionDigits = 2,
): string {
  const amount = dnumFormat([value, decimals], {
    digits: maxFractionDigits,
    trailingZeros: false,
  });
  return `${amount} ${symbol}`;
}

/** Format a WAD ratio (1e18 = 100%) as a percentage string. */
export function formatPct(wad: bigint, maxFractionDigits = 1): string {
  const pct = multiply([wad, 18], [100n, 0]);
  return `${dnumFormat(pct, { digits: maxFractionDigits, trailingZeros: false })}%`;
}

/** Performance fee — WAD share of interest (morpho-api-reference.md §5.1). */
export function formatWadFee(wad: bigint): string {
  return formatPct(wad, 2);
}

const SECONDS_PER_YEAR = 365n * 24n * 60n * 60n;
const WAD = 10n ** 18n;

/**
 * Management fee — WAD per-second rate on totalAssets (VaultV2.sol:681–683).
 * Returns display label + optional APR hint when non-zero.
 */
export function formatManagementFee(wadPerSec: bigint): { label: string; hint?: string } {
  if (wadPerSec === 0n) {
    return { label: "0% management fee", hint: "No AUM drag — fee on yield only" };
  }
  const aprWad = (wadPerSec * SECONDS_PER_YEAR) / WAD;
  return {
    label: `${formatPct(aprWad, 2)} APR (approx.)`,
    hint: `On-chain WAD/s rate: ${wadPerSec.toString()}`,
  };
}

export function shortenAddress(addr: string, chars = 4): string {
  if (!addr || addr.length < 10) return addr || "—";
  return `${addr.slice(0, 6)}…${addr.slice(-chars)}`;
}

export function formatTimestamp(unix: bigint): string {
  if (unix === 0n) return "—";
  return new Date(Number(unix) * 1000).toLocaleString();
}

export function formatAgeSeconds(ageSec: number): string {
  if (ageSec < 60) return `${ageSec}s ago`;
  if (ageSec < 3600) return `${Math.floor(ageSec / 60)}m ago`;
  if (ageSec < 86400) return `${Math.floor(ageSec / 3600)}h ago`;
  return `${Math.floor(ageSec / 86400)}d ago`;
}

/** IOracle price scale exponent — IOracle.sol:11–13 */
export function morphoOraclePriceScaleExp(
  loanDecimals: number,
  collateralDecimals: number,
): number {
  return 36 + loanDecimals - collateralDecimals;
}

/** Morpho IOracle.price() → human USD-like quote (collateral in loan units) via dnum. */
export function formatMorphoOraclePrice(
  price: bigint,
  loanDecimals: number,
  collateralDecimals: number,
  maxFractionDigits = 2,
): string {
  const scaleExp = morphoOraclePriceScaleExp(loanDecimals, collateralDecimals);
  return `$${dnumFormat([price, scaleExp], { digits: maxFractionDigits, trailingZeros: false })}`;
}
