"use client";

import { useEffect, useMemo } from "react";
import { useReadContracts } from "wagmi";
import type { Address, Hex } from "viem";

import { adapterV2FactoryAbi } from "@/abis/adapterV2Factory";
import { chainlinkAggregatorAbi, morphoOracleAbi } from "@/abis/chainlinkOracle";
import { morphoMarketAdapterV2Abi } from "@/abis/morphoMarketAdapterV2";
import {
  morphoAbi,
  type MorphoMarketParams,
  type MorphoMarketState,
} from "@/abis/morpho";
import { vaultV2Abi } from "@/abis/vaultV2";
import { vaultV2ExtendedReadAbi } from "@/abis/vaultV2Extended";
import {
  ADAPTER_V2_FACTORY,
  isConfigured,
  MORPHO,
  VAULT_ADDRESS,
} from "@/config/contracts";
import {
  ADAPTER_ADDRESS,
  approvedMarkets,
  USDC_DECIMALS,
} from "@/config/markets";
import { formatPct } from "@/lib/format";
import {
  marketUtilization,
  oracleFreshnessStatus,
  type HealthStatus,
} from "@/lib/health";
import { bindingCap, marketCapId } from "@/lib/vaultIds";

const vaultReadAbi = [...vaultV2Abi, ...vaultV2ExtendedReadAbi] as const;
const ZERO = "0x0000000000000000000000000000000000000000" as Address;

export type AllocationStatus = "active" | "cap0" | "error";

export type AllocationRow = {
  marketId: Hex;
  label: string;
  collateralSymbol: string;
  oracleLabel: string;
  params: MorphoMarketParams | undefined;
  /** Share-price-adjusted USDC exposure (expectedSupplyAssets). */
  allocated: bigint | undefined;
  /** Vault caps[id].allocation — cap utilization numerator. */
  vaultAllocation: bigint | undefined;
  absoluteCap: bigint | undefined;
  relativeCap: bigint | undefined;
  bindingCapValue: bigint | undefined;
  /** allocation[id] / bindingCap; null when cap is zero or reads failed. May exceed 100. */
  capUtilizationPct: number | null;
  /** Morpho market borrow/supply — separate from cap utilization. */
  marketUtilization: number | null;
  lltvLabel: string;
  oracleAddress: Address | undefined;
  oracleStatus: HealthStatus;
  status: AllocationStatus;
  readFailed: boolean;
};

export type UseAllocationsResult = {
  adapter: Address | undefined;
  rows: AllocationRow[];
  totalAllocated: bigint | undefined;
  idle: bigint | undefined;
  totalAssets: bigint | undefined;
  assetDecimals: number;
  isLoading: boolean;
  isError: boolean;
};

function isZeroAddress(addr: Address | undefined): boolean {
  return !addr || addr.toLowerCase() === ZERO.toLowerCase();
}

function callFailed(result: { status: string } | undefined): boolean {
  return result?.status === "failure";
}

function capUtilizationPctFromAllocation(
  vaultAllocation: bigint,
  bindingCapValue: bigint,
): number | null {
  if (bindingCapValue === 0n) return null;
  return Number((vaultAllocation * 10_000n) / bindingCapValue) / 100;
}

/**
 * Per-market vault allocations (read-only).
 *
 * Allocated display: adapter.expectedSupplyAssets(marketId) — IMorphoMarketV1AdapterV2.sol:50
 * Cap utilization: vault.allocation(id) vs bindingCap — VaultV2.sol:592–597
 * Cap id: keccak256("this/marketParams", adapter, params) — MorphoMarketV1AdapterV2.sol:271
 */
export function useAllocations(): UseAllocationsResult {
  const enabled = isConfigured();
  const nowSec = Math.floor(Date.now() / 1000);

  const vaultQuery = useReadContracts({
    contracts: [
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "adaptersLength" },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "adapters", args: [0n] },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "totalAssets" },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "decimals" },
      {
        address: ADAPTER_V2_FACTORY,
        abi: adapterV2FactoryAbi,
        functionName: "morphoMarketV1AdapterV2",
        args: [VAULT_ADDRESS],
      },
    ],
    query: { enabled },
  });

  const adapterFromVault = vaultQuery.data?.[1]?.result as Address | undefined;
  const adapterFromFactory = vaultQuery.data?.[4]?.result as Address | undefined;
  const totalAssets = vaultQuery.data?.[2]?.result as bigint | undefined;
  const vaultDecimalsRaw = vaultQuery.data?.[3]?.result;

  const assetDecimals =
    vaultDecimalsRaw !== undefined ? Number(vaultDecimalsRaw) : USDC_DECIMALS;

  const adapter = useMemo((): Address | undefined => {
    if (ADAPTER_ADDRESS && !isZeroAddress(ADAPTER_ADDRESS)) return ADAPTER_ADDRESS;
    if (adapterFromVault && !isZeroAddress(adapterFromVault)) return adapterFromVault;
    if (adapterFromFactory && !isZeroAddress(adapterFromFactory)) return adapterFromFactory;
    return undefined;
  }, [adapterFromVault, adapterFromFactory]);

  const morphoContracts = useMemo(
    () =>
      approvedMarkets.flatMap((m) => [
        {
          address: MORPHO,
          abi: morphoAbi,
          functionName: "idToMarketParams" as const,
          args: [m.id] as const,
        },
        {
          address: MORPHO,
          abi: morphoAbi,
          functionName: "market" as const,
          args: [m.id] as const,
        },
      ]),
    [],
  );

  const morphoQuery = useReadContracts({
    contracts: morphoContracts,
    query: { enabled },
  });

  type MarketRead = {
    config: (typeof approvedMarkets)[number];
    params: MorphoMarketParams | undefined;
    paramsFailed: boolean;
    marketState: MorphoMarketState | undefined;
    marketFailed: boolean;
  };

  const marketReads: MarketRead[] = useMemo(() => {
    return approvedMarkets.map((m, i) => {
      const params = morphoQuery.data?.[i * 2]?.result as MorphoMarketParams | undefined;
      const paramsFailed = callFailed(morphoQuery.data?.[i * 2]);
      const collateralMismatch =
        Boolean(
          m.collateralAddress &&
            params &&
            params.collateralToken.toLowerCase() !== m.collateralAddress.toLowerCase(),
        );

      return {
        config: m,
        params: paramsFailed || collateralMismatch ? undefined : params,
        paramsFailed: paramsFailed || collateralMismatch,
        marketState: morphoQuery.data?.[i * 2 + 1]?.result as MorphoMarketState | undefined,
        marketFailed: callFailed(morphoQuery.data?.[i * 2 + 1]),
      };
    });
  }, [morphoQuery.data]);

  const allocationContracts = useMemo(() => {
    const list: {
      address: Address;
      abi: typeof morphoMarketAdapterV2Abi | typeof vaultReadAbi;
      functionName: "expectedSupplyAssets" | "absoluteCap" | "relativeCap" | "allocation";
      args: readonly [Hex];
    }[] = [];

    for (const { config, params } of marketReads) {
      if (!adapter || !params) continue;
      const capId = marketCapId(adapter, params);
      list.push({
        address: adapter,
        abi: morphoMarketAdapterV2Abi,
        functionName: "expectedSupplyAssets",
        args: [config.id],
      });
      list.push({
        address: VAULT_ADDRESS,
        abi: vaultReadAbi,
        functionName: "absoluteCap",
        args: [capId],
      });
      list.push({
        address: VAULT_ADDRESS,
        abi: vaultReadAbi,
        functionName: "relativeCap",
        args: [capId],
      });
      list.push({
        address: VAULT_ADDRESS,
        abi: vaultReadAbi,
        functionName: "allocation",
        args: [capId],
      });
    }

    return list;
  }, [adapter, marketReads]);

  const allocationQuery = useReadContracts({
    contracts: allocationContracts,
    query: { enabled: enabled && allocationContracts.length > 0 },
  });

  const oracleAddresses = useMemo(() => {
    const addrs: Address[] = [];
    for (const { params } of marketReads) {
      if (params?.oracle && !isZeroAddress(params.oracle)) {
        addrs.push(params.oracle);
      }
    }
    return [...new Set(addrs.map((a) => a.toLowerCase()))].map((a) => a as Address);
  }, [marketReads]);

  const oracleContracts = useMemo(
    () =>
      oracleAddresses.flatMap((oracle) => [
        { address: oracle, abi: morphoOracleAbi, functionName: "price" as const },
        {
          address: oracle,
          abi: chainlinkAggregatorAbi,
          functionName: "latestRoundData" as const,
        },
      ]),
    [oracleAddresses],
  );

  const oracleQuery = useReadContracts({
    contracts: oracleContracts,
    query: { enabled: oracleContracts.length > 0 },
  });

  const oracleByAddress = useMemo(() => {
    const map = new Map<
      string,
      { priceOk: boolean; updatedAt: bigint | undefined; updatedAtOk: boolean }
    >();
    oracleAddresses.forEach((addr, i) => {
      const priceResult = oracleQuery.data?.[i * 2];
      const roundResult = oracleQuery.data?.[i * 2 + 1];
      const round = roundResult?.result as
        | readonly [bigint, bigint, bigint, bigint, bigint]
        | undefined;
      map.set(addr.toLowerCase(), {
        priceOk: priceResult?.status === "success",
        updatedAt: round?.[3],
        updatedAtOk: roundResult?.status === "success",
      });
    });
    return map;
  }, [oracleAddresses, oracleQuery.data]);

  const { rows, totalAllocated } = useMemo(() => {
    let readIdx = 0;
    const allocationValues: bigint[] = [];
    let allAllocResolved = true;

    const rows: AllocationRow[] = marketReads.map(
      ({ config, params, paramsFailed, marketState, marketFailed }) => {
        let allocated: bigint | undefined;
        let allocatedFailed = false;
        let vaultAllocation: bigint | undefined;
        let vaultAllocationFailed = false;
        let absoluteCap: bigint | undefined;
        let absoluteCapFailed = false;
        let relativeCap: bigint | undefined;
        let relativeCapFailed = false;

        if (adapter && params) {
          const allocResult = allocationQuery.data?.[readIdx];
          allocatedFailed = callFailed(allocResult);
          if (!allocatedFailed) {
            allocated = allocResult?.result as bigint | undefined;
            allocationValues.push(allocated ?? 0n);
          } else {
            allAllocResolved = false;
          }
          readIdx++;

          const absResult = allocationQuery.data?.[readIdx];
          absoluteCapFailed = callFailed(absResult);
          if (!absoluteCapFailed) {
            absoluteCap = absResult?.result as bigint | undefined;
          }
          readIdx++;

          const relResult = allocationQuery.data?.[readIdx];
          relativeCapFailed = callFailed(relResult);
          if (!relativeCapFailed) {
            relativeCap = relResult?.result as bigint | undefined;
          }
          readIdx++;

          const vaultAllocResult = allocationQuery.data?.[readIdx];
          vaultAllocationFailed = callFailed(vaultAllocResult);
          if (!vaultAllocationFailed) {
            vaultAllocation = vaultAllocResult?.result as bigint | undefined;
          }
          readIdx++;
        } else if (!adapter && params && !paramsFailed) {
          allocated = 0n;
          allocationValues.push(0n);
        } else if (paramsFailed || !params) {
          allAllocResolved = false;
        }

        const bindingCapValue =
          absoluteCap !== undefined &&
          relativeCap !== undefined &&
          totalAssets !== undefined &&
          !absoluteCapFailed &&
          !relativeCapFailed
            ? bindingCap(absoluteCap, relativeCap, totalAssets)
            : undefined;

        const capUtilizationPct =
          vaultAllocation !== undefined &&
          bindingCapValue !== undefined &&
          !vaultAllocationFailed
            ? capUtilizationPctFromAllocation(vaultAllocation, bindingCapValue)
            : null;

        const morphoUtil =
          marketState && !marketFailed
            ? marketUtilization(marketState.totalSupplyAssets, marketState.totalBorrowAssets)
            : null;

        const oracle = params?.oracle;
        const oracleInfo = oracle ? oracleByAddress.get(oracle.toLowerCase()) : undefined;
        let oracleStatus: HealthStatus = "unknown";
        if (oracle && oracleInfo) {
          if (!oracleInfo.priceOk) {
            oracleStatus = "amber";
          } else if (oracleInfo.updatedAtOk && oracleInfo.updatedAt !== undefined) {
            oracleStatus = oracleFreshnessStatus(oracleInfo.updatedAt, nowSec);
          } else {
            oracleStatus = "green";
          }
        } else if (params && !paramsFailed && oracle) {
          oracleStatus = "amber";
        }

        const capsReadFailed =
          paramsFailed ||
          allocatedFailed ||
          absoluteCapFailed ||
          relativeCapFailed ||
          vaultAllocationFailed;

        const invariantViolation =
          allocated !== undefined &&
          absoluteCap !== undefined &&
          allocated > 0n &&
          absoluteCap === 0n;

        const readFailed = capsReadFailed || invariantViolation;

        let status: AllocationStatus = "active";
        if (readFailed) {
          status = "error";
        } else if (absoluteCap === 0n) {
          status = "cap0";
        }

        return {
          marketId: config.id,
          label: config.label,
          collateralSymbol: config.collateralSymbol,
          oracleLabel: config.oracleLabel,
          params,
          allocated: allocatedFailed || invariantViolation ? undefined : allocated,
          vaultAllocation: vaultAllocationFailed ? undefined : vaultAllocation,
          absoluteCap: absoluteCapFailed ? undefined : absoluteCap,
          relativeCap: relativeCapFailed ? undefined : relativeCap,
          bindingCapValue,
          capUtilizationPct: readFailed ? null : capUtilizationPct,
          marketUtilization: morphoUtil,
          lltvLabel: params && !paramsFailed ? formatPct(params.lltv, 0) : "—",
          oracleAddress: oracle,
          oracleStatus,
          status,
          readFailed,
        };
      },
    );

    const totalAllocated = allAllocResolved
      ? allocationValues.reduce((s, v) => s + v, 0n)
      : undefined;

    return { rows, totalAllocated };
  }, [marketReads, adapter, allocationQuery.data, oracleByAddress, nowSec, totalAssets]);

  const idle = useMemo(() => {
    if (totalAssets === undefined || totalAllocated === undefined) return undefined;
    if (totalAssets < totalAllocated) return 0n;
    return totalAssets - totalAllocated;
  }, [totalAssets, totalAllocated]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (totalAssets === undefined || totalAllocated === undefined || idle === undefined) return;

    if (totalAssets < totalAllocated) {
      console.warn("[useAllocations] idle underflow clamped to 0", {
        totalAssets: totalAssets.toString(),
        totalAllocated: totalAllocated.toString(),
      });
    }

    if (totalAllocated + idle !== totalAssets) {
      console.warn("[useAllocations] sum mismatch (allocated + idle ≠ totalAssets)", {
        totalAssets: totalAssets.toString(),
        totalAllocated: totalAllocated.toString(),
        idle: idle.toString(),
      });
    }
  }, [totalAssets, totalAllocated, idle]);

  const vaultFailed = vaultQuery.data?.some((r) => r.status === "failure") ?? false;
  const morphoFailed = morphoQuery.data?.some((r) => r.status === "failure") ?? false;

  return {
    adapter,
    rows,
    totalAllocated,
    idle,
    totalAssets,
    assetDecimals,
    isLoading: vaultQuery.isLoading || morphoQuery.isLoading || allocationQuery.isLoading,
    isError:
      vaultQuery.isError ||
      morphoQuery.isError ||
      allocationQuery.isError ||
      vaultFailed ||
      morphoFailed,
  };
}

export { USDC_DECIMALS };
