export type HealthStatus = "green" | "amber" | "red" | "unknown";

/** Market utilization = borrow / supply (0–1). */
export function marketUtilization(totalSupply: bigint, totalBorrow: bigint): number | null {
  if (totalSupply === 0n) return totalBorrow > 0n ? 1 : 0;
  return Number(totalBorrow) / Number(totalSupply);
}

export function utilizationStatus(utilization: number | null): HealthStatus {
  if (utilization === null || Number.isNaN(utilization)) return "unknown";
  if (utilization >= 0.95) return "red";
  if (utilization >= 0.85) return "amber";
  return "green";
}

/** Oracle feed age in seconds → health (Chainlink staleness heuristic). */
export function oracleFreshnessStatus(updatedAt: bigint, nowSec: number, maxAgeSec = 86_400): HealthStatus {
  if (updatedAt === 0n) return "unknown";
  const age = nowSec - Number(updatedAt);
  if (age < 0) return "green";
  if (age <= maxAgeSec / 4) return "green";
  if (age <= maxAgeSec) return "amber";
  return "red";
}

/** Vault allocation vs cap (0–1). */
export function capUsageStatus(allocation: bigint, cap: bigint): HealthStatus {
  if (cap === 0n) return allocation > 0n ? "red" : "unknown";
  const ratio = Number(allocation) / Number(cap);
  if (ratio >= 0.95) return "red";
  if (ratio >= 0.8) return "amber";
  return "green";
}

export function worstStatus(statuses: HealthStatus[]): HealthStatus {
  if (statuses.includes("red")) return "red";
  if (statuses.includes("amber")) return "amber";
  if (statuses.every((s) => s === "unknown")) return "unknown";
  return "green";
}
