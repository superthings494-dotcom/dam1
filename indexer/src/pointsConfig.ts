/** Tier multipliers — sign-off STEP 1 */
export function multiplierForAgeDays(ageDays: number): number {
  if (ageDays >= 90) return 2.5;
  if (ageDays >= 30) return 1.5;
  return 1.0;
}

export const VESTING_DAYS = 30;
export const ACCRUAL_INTERVAL_HOURS = 1;
export const REORG_DEPTH = 30;
export const LOG_PAGE_SIZE = 2000n;

/** Seconds in one accrual tick */
export const ACCRUAL_INTERVAL_SEC = ACCRUAL_INTERVAL_HOURS * 3600;

/** Vesting fraction for points earned while tranche age < VESTING_DAYS */
export function vestingFraction(ageDays: number): number {
  if (ageDays >= VESTING_DAYS) return 1;
  if (ageDays <= 0) return 0;
  return ageDays / VESTING_DAYS;
}

export type PointConfig = {
  base_rate: number;
};

export function assetsToHuman(assets: bigint, decimals: number): number {
  return Number(assets) / 10 ** decimals;
}
