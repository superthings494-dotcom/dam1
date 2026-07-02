"use client";

import { useMemo } from "react";
import { useReadContracts } from "wagmi";

import { chainlinkAggregatorAbi, morphoOracleAbi } from "@/abis/chainlinkOracle";
import { morphoAbi, type MorphoMarketParams, type MorphoMarketState } from "@/abis/morpho";
import { isConfigured, MORPHO } from "@/config/contracts";
import { MARKETS } from "@/config/markets";
import { formatPct } from "@/lib/format";
import { marketUtilization, oracleFreshnessStatus, utilizationStatus, type HealthStatus } from "@/lib/health";

export type MarketHealthRow = {
  marketId: `0x${string}`;
  label: string;
  collateralSymbol: string;
  params: MorphoMarketParams | undefined;
  market: MorphoMarketState | undefined;
  oraclePrice: bigint | undefined;
  utilization: number | null;
  utilizationStatus: HealthStatus;
  lltvLabel: string;
  oracleAddress: `0x${string}` | undefined;
  oracleUpdatedAt: bigint | undefined;
  oracleFreshness: HealthStatus;
};

export function useMarketHealth() {
  const enabled = isConfigured();
  const nowSec = Math.floor(Date.now() / 1000);

  const morphoContracts = MARKETS.flatMap((m) => [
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
  ]);

  const { data: morphoData, isLoading: morphoLoading } = useReadContracts({
    contracts: morphoContracts,
    query: { enabled },
  });

  const oracleAddresses = useMemo(() => {
    const addrs: `0x${string}`[] = [];
    for (let i = 0; i < MARKETS.length; i++) {
      const params = morphoData?.[i * 2]?.result as MorphoMarketParams | undefined;
      if (params?.oracle) addrs.push(params.oracle);
    }
    return [...new Set(addrs)];
  }, [morphoData]);

  const oracleContracts = oracleAddresses.flatMap((oracle) => [
    { address: oracle, abi: morphoOracleAbi, functionName: "price" as const },
    { address: oracle, abi: chainlinkAggregatorAbi, functionName: "latestRoundData" as const },
  ]);

  const { data: oracleData, isLoading: oracleLoading } = useReadContracts({
    contracts: oracleContracts,
    query: { enabled: oracleContracts.length > 0 },
  });

  const oracleByAddress = useMemo(() => {
    const map = new Map<
      string,
      { price: bigint | undefined; updatedAt: bigint | undefined }
    >();
    oracleAddresses.forEach((addr, i) => {
      const price = oracleData?.[i * 2]?.result as bigint | undefined;
      const round = oracleData?.[i * 2 + 1]?.result as
        | readonly [bigint, bigint, bigint, bigint, bigint]
        | undefined;
      map.set(addr.toLowerCase(), {
        price,
        updatedAt: round?.[3],
      });
    });
    return map;
  }, [oracleAddresses, oracleData]);

  const markets: MarketHealthRow[] = useMemo(() => {
    return MARKETS.map((m, i) => {
      const params = morphoData?.[i * 2]?.result as MorphoMarketParams | undefined;
      const market = morphoData?.[i * 2 + 1]?.result as MorphoMarketState | undefined;
      const utilization = market
        ? marketUtilization(market.totalSupplyAssets, market.totalBorrowAssets)
        : null;
      const oracle = params?.oracle;
      const oracleInfo = oracle ? oracleByAddress.get(oracle.toLowerCase()) : undefined;

      return {
        marketId: m.id,
        label: m.label,
        collateralSymbol: m.collateralSymbol,
        params,
        market,
        oraclePrice: oracleInfo?.price,
        utilization,
        utilizationStatus: utilizationStatus(utilization),
        lltvLabel: params ? formatPct(params.lltv, 0) : "—",
        oracleAddress: oracle,
        oracleUpdatedAt: oracleInfo?.updatedAt,
        oracleFreshness: oracleInfo?.updatedAt
          ? oracleFreshnessStatus(oracleInfo.updatedAt, nowSec)
          : "unknown",
      };
    });
  }, [morphoData, oracleByAddress, nowSec]);

  return {
    markets,
    isLoading: morphoLoading || oracleLoading,
  };
}
