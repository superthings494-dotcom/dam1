"use client";

import { useEffect, useMemo } from "react";
import { useBlock, useReadContracts } from "wagmi";
import type { Address, Hex } from "viem";

import { chainlinkAggregatorAbi, morphoOracleAbi } from "@/abis/chainlinkOracle";
import { erc20Abi } from "@/abis/erc20";
import { morphoAbi, type MorphoMarketParams } from "@/abis/morpho";
import {
  morphoChainlinkOracleV2Abi,
  ORACLE_FEED_GETTER_NAMES,
  type OracleFeedGetterName,
} from "@/abis/morphoChainlinkOracleV2";
import { BASE_CHAIN_ID } from "@/config/chains";
import { isConfigured, MORPHO } from "@/config/contracts";
import { approvedMarkets, chainlinkFeedHeartbeats } from "@/config/markets";
import {
  formatMorphoOraclePrice,
  morphoOraclePriceScaleExp,
} from "@/lib/format";

const ZERO = "0x0000000000000000000000000000000000000000" as Address;

export type OracleFeedSlot = OracleFeedGetterName;

export type FeedStatus = {
  slot: OracleFeedSlot;
  address: Address;
  description: string | undefined;
  feedDecimals: number | undefined;
  updatedAt: bigint | undefined;
  ageSec: number | undefined;
  heartbeatSec: number | undefined;
  heartbeatSourceUrl: string | undefined;
  readFailed: boolean;
};

export type OracleDotStatus = "green" | "amber" | "red" | "grey";

export type OracleStatusRow = {
  marketId: Hex;
  label: string;
  collateralSymbol: string;
  oracleAddress: Address | undefined;
  priceRaw: bigint | undefined;
  priceFormatted: string | undefined;
  priceScaleExp: number | undefined;
  loanDecimals: number | undefined;
  collateralDecimals: number | undefined;
  feeds: FeedStatus[];
  feedCount: number;
  worstAgeSec: number | undefined;
  freshnessExposed: boolean;
  status: OracleDotStatus;
  statusReason: string;
  readFailed: boolean;
};

export type UseOracleStatusResult = {
  rows: OracleStatusRow[];
  chainBlockNumber: bigint | undefined;
  chainTimestamp: number | undefined;
  isLoading: boolean;
  isError: boolean;
};

function isZeroAddress(addr: Address | undefined): boolean {
  return !addr || addr.toLowerCase() === ZERO.toLowerCase();
}

function callOk(result: { status: string } | undefined): boolean {
  return result?.status === "success";
}

function computeRowStatus(
  priceOk: boolean,
  feeds: FeedStatus[],
  freshnessExposed: boolean,
): { status: OracleDotStatus; statusReason: string } {
  if (!priceOk) {
    return { status: "red", statusReason: "oracle unreachable" };
  }
  if (!freshnessExposed || feeds.length === 0) {
    return { status: "grey", statusReason: "not exposed" };
  }

  const readableFeeds = feeds.filter((f) => !f.readFailed && f.updatedAt !== undefined);
  if (readableFeeds.length === 0) {
    return { status: "grey", statusReason: "feed read failed" };
  }

  const allHaveHeartbeat = readableFeeds.every(
    (f) => chainlinkFeedHeartbeats[f.address]?.heartbeatSec !== undefined,
  );
  if (!allHaveHeartbeat) {
    return { status: "grey", statusReason: "age shown, no SLA" };
  }

  const anyStale = readableFeeds.some((f) => {
    const hb = chainlinkFeedHeartbeats[f.address]?.heartbeatSec;
    return hb !== undefined && f.ageSec !== undefined && f.ageSec > hb;
  });
  if (anyStale) {
    return { status: "amber", statusReason: "stale feed" };
  }

  return { status: "green", statusReason: "feeds within SLA" };
}

/**
 * Oracle price + underlying Chainlink feed freshness (read-only).
 * See contracts/docs/morpho-api-reference.md §11.
 */
export function useOracleStatus(): UseOracleStatusResult {
  const enabled = isConfigured();

  const { data: block, isLoading: blockLoading } = useBlock({
    chainId: BASE_CHAIN_ID,
    watch: true,
    query: { enabled },
  });

  const chainTimestamp =
    block?.timestamp !== undefined ? Number(block.timestamp) : undefined;

  // Batch A — idToMarketParams
  const paramsContracts = useMemo(
    () =>
      approvedMarkets.map((m) => ({
        address: MORPHO,
        abi: morphoAbi,
        functionName: "idToMarketParams" as const,
        args: [m.id] as const,
      })),
    [],
  );

  const paramsQuery = useReadContracts({
    contracts: paramsContracts,
    allowFailure: true,
    query: { enabled },
  });

  type MarketContext = {
    config: (typeof approvedMarkets)[number];
    params: MorphoMarketParams | undefined;
    paramsFailed: boolean;
  };

  const marketContexts: MarketContext[] = useMemo(() => {
    return approvedMarkets.map((m, i) => {
      const result = paramsQuery.data?.[i];
      const paramsFailed = !callOk(result);
      return {
        config: m,
        params: paramsFailed ? undefined : (result?.result as MorphoMarketParams | undefined),
        paramsFailed,
      };
    });
  }, [paramsQuery.data]);

  // Batch B — ERC20 decimals (deduped loan + collateral tokens)
  const tokenAddresses = useMemo(() => {
    const set = new Set<string>();
    for (const { params } of marketContexts) {
      if (params?.loanToken) set.add(params.loanToken.toLowerCase());
      if (params?.collateralToken) set.add(params.collateralToken.toLowerCase());
    }
    return [...set].map((a) => a as Address);
  }, [marketContexts]);

  const decimalsQuery = useReadContracts({
    contracts: tokenAddresses.map((address) => ({
      address,
      abi: erc20Abi,
      functionName: "decimals" as const,
    })),
    allowFailure: true,
    query: { enabled: enabled && tokenAddresses.length > 0 },
  });

  const decimalsByToken = useMemo(() => {
    const map = new Map<string, number>();
    tokenAddresses.forEach((addr, i) => {
      const result = decimalsQuery.data?.[i];
      if (result && callOk(result) && result.result !== undefined) {
        map.set(addr.toLowerCase(), Number(result.result));
      }
    });
    return map;
  }, [tokenAddresses, decimalsQuery.data]);

  // Batch C — price + feed getters per oracle
  const oracleProbeContracts = useMemo(() => {
    const list: {
      marketIndex: number;
      kind: "price" | OracleFeedGetterName;
      address: Address;
      abi: typeof morphoOracleAbi | typeof morphoChainlinkOracleV2Abi;
      functionName: string;
    }[] = [];

    marketContexts.forEach(({ params, paramsFailed }, marketIndex) => {
      if (paramsFailed || !params?.oracle || isZeroAddress(params.oracle)) return;
      list.push({
        marketIndex,
        kind: "price",
        address: params.oracle,
        abi: morphoOracleAbi,
        functionName: "price",
      });
      for (const getter of ORACLE_FEED_GETTER_NAMES) {
        list.push({
          marketIndex,
          kind: getter,
          address: params.oracle,
          abi: morphoChainlinkOracleV2Abi,
          functionName: getter,
        });
      }
    });

    return list;
  }, [marketContexts]);

  const oracleProbeQuery = useReadContracts({
    contracts: oracleProbeContracts.map(({ address, abi, functionName }) => ({
      address,
      abi,
      functionName: functionName as "price" | OracleFeedGetterName,
    })),
    allowFailure: true,
    query: { enabled: enabled && oracleProbeContracts.length > 0 },
  });

  type DiscoveredFeed = {
    marketIndex: number;
    slot: OracleFeedGetterName;
    address: Address;
  };

  const { probesByMarket, discoveredFeeds } = useMemo(() => {
    const probesByMarket = new Map<
      number,
      {
        priceRaw: bigint | undefined;
        priceOk: boolean;
        getterResults: Partial<Record<OracleFeedGetterName, { ok: boolean; feed?: Address }>>;
      }
    >();

    const discovered: DiscoveredFeed[] = [];

    oracleProbeContracts.forEach((probe, i) => {
      const result = oracleProbeQuery.data?.[i];
      const ok = callOk(result);
      let entry = probesByMarket.get(probe.marketIndex);
      if (!entry) {
        entry = { priceRaw: undefined, priceOk: false, getterResults: {} };
        probesByMarket.set(probe.marketIndex, entry);
      }

      if (probe.kind === "price") {
        entry.priceOk = ok;
        if (ok) entry.priceRaw = result?.result as bigint | undefined;
      } else {
        const feedAddr = ok ? (result?.result as Address) : undefined;
        entry.getterResults[probe.kind] = { ok, feed: feedAddr };
        if (ok && feedAddr && !isZeroAddress(feedAddr)) {
          discovered.push({ marketIndex: probe.marketIndex, slot: probe.kind, address: feedAddr });
        }
      }
    });

    return { probesByMarket, discoveredFeeds: discovered };
  }, [oracleProbeContracts, oracleProbeQuery.data]);

  // Batch D — Chainlink reads on discovered feeds (deduped by address)
  const uniqueFeedAddresses = useMemo(() => {
    const seen = new Set<string>();
    const addrs: Address[] = [];
    for (const { address } of discoveredFeeds) {
      const key = address.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        addrs.push(address);
      }
    }
    return addrs;
  }, [discoveredFeeds]);

  const feedReadContracts = useMemo(
    () =>
      uniqueFeedAddresses.flatMap((address) => [
        { address, abi: chainlinkAggregatorAbi, functionName: "latestRoundData" as const },
        { address, abi: chainlinkAggregatorAbi, functionName: "decimals" as const },
        { address, abi: chainlinkAggregatorAbi, functionName: "description" as const },
      ]),
    [uniqueFeedAddresses],
  );

  const feedQuery = useReadContracts({
    contracts: feedReadContracts,
    allowFailure: true,
    query: { enabled: enabled && feedReadContracts.length > 0 },
  });

  const feedDataByAddress = useMemo(() => {
    const map = new Map<
      string,
      {
        updatedAt: bigint | undefined;
        description: string | undefined;
        feedDecimals: number | undefined;
        readFailed: boolean;
      }
    >();

    uniqueFeedAddresses.forEach((addr, feedIndex) => {
      const base = feedIndex * 3;
      const roundResult = feedQuery.data?.[base];
      const decResult = feedQuery.data?.[base + 1];
      const descResult = feedQuery.data?.[base + 2];

      const roundOk = callOk(roundResult);
      const round = roundOk
        ? (roundResult?.result as readonly [bigint, bigint, bigint, bigint, bigint] | undefined)
        : undefined;

      map.set(addr.toLowerCase(), {
        updatedAt: round?.[3],
        description: callOk(descResult) ? (descResult?.result as string) : undefined,
        feedDecimals: callOk(decResult) ? Number(decResult?.result) : undefined,
        readFailed: !roundOk,
      });
    });

    return map;
  }, [uniqueFeedAddresses, feedQuery.data]);

  const rows: OracleStatusRow[] = useMemo(() => {
    return marketContexts.map(({ config, params, paramsFailed }, marketIndex) => {
      if (paramsFailed || !params) {
        return {
          marketId: config.id,
          label: config.label,
          collateralSymbol: config.collateralSymbol,
          oracleAddress: undefined,
          priceRaw: undefined,
          priceFormatted: undefined,
          priceScaleExp: undefined,
          loanDecimals: undefined,
          collateralDecimals: undefined,
          feeds: [],
          feedCount: 0,
          worstAgeSec: undefined,
          freshnessExposed: false,
          status: "red" as const,
          statusReason: "market params read failed",
          readFailed: true,
        };
      }

      const loanDecimals = decimalsByToken.get(params.loanToken.toLowerCase());
      const collateralDecimals = decimalsByToken.get(params.collateralToken.toLowerCase());
      const probe = probesByMarket.get(marketIndex);
      const priceOk = probe?.priceOk ?? false;
      const priceRaw = probe?.priceRaw;

      const anyGetterOk = ORACLE_FEED_GETTER_NAMES.some(
        (g) => probe?.getterResults[g]?.ok === true,
      );
      const freshnessExposed = anyGetterOk;

      const marketFeeds = discoveredFeeds.filter((f) => f.marketIndex === marketIndex);
      const feeds: FeedStatus[] = marketFeeds.map(({ slot, address }) => {
        const data = feedDataByAddress.get(address.toLowerCase());
        const hbConfig = chainlinkFeedHeartbeats[address];
        const updatedAt = data?.readFailed ? undefined : data?.updatedAt;
        const ageSec =
          chainTimestamp !== undefined && updatedAt !== undefined
            ? chainTimestamp - Number(updatedAt)
            : undefined;

        return {
          slot,
          address,
          description: data?.description,
          feedDecimals: data?.feedDecimals,
          updatedAt,
          ageSec: ageSec !== undefined && ageSec >= 0 ? ageSec : undefined,
          heartbeatSec: hbConfig?.heartbeatSec,
          heartbeatSourceUrl: hbConfig?.sourceUrl,
          readFailed: data?.readFailed ?? true,
        };
      });

      const ages = feeds
        .map((f) => f.ageSec)
        .filter((a): a is number => a !== undefined);
      const worstAgeSec = ages.length > 0 ? Math.max(...ages) : undefined;

      const { status, statusReason } = computeRowStatus(priceOk, feeds, freshnessExposed);

      let priceFormatted: string | undefined;
      let priceScaleExp: number | undefined;
      if (
        priceOk &&
        priceRaw !== undefined &&
        loanDecimals !== undefined &&
        collateralDecimals !== undefined
      ) {
        priceScaleExp = morphoOraclePriceScaleExp(loanDecimals, collateralDecimals);
        priceFormatted = formatMorphoOraclePrice(priceRaw, loanDecimals, collateralDecimals);
      }

      return {
        marketId: config.id,
        label: config.label,
        collateralSymbol: config.collateralSymbol,
        oracleAddress: params.oracle,
        priceRaw: priceOk ? priceRaw : undefined,
        priceFormatted,
        priceScaleExp,
        loanDecimals,
        collateralDecimals,
        feeds,
        feedCount: feeds.length,
        worstAgeSec,
        freshnessExposed,
        status,
        statusReason,
        readFailed: paramsFailed,
      };
    });
  }, [
    marketContexts,
    decimalsByToken,
    probesByMarket,
    discoveredFeeds,
    feedDataByAddress,
    chainTimestamp,
  ]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const cbbtc = rows.find((r) => r.collateralSymbol === "cbBTC");
    if (!cbbtc?.priceRaw || cbbtc.priceScaleExp === undefined) return;
    console.log("[useOracleStatus] cbBTC price normalization (raw)", {
      blockNumber: block?.number?.toString(),
      chainTimestamp,
      priceRaw: cbbtc.priceRaw.toString(),
      loanDecimals: cbbtc.loanDecimals,
      collateralDecimals: cbbtc.collateralDecimals,
      scaleExp: cbbtc.priceScaleExp,
      formatted: cbbtc.priceFormatted,
    });
  }, [rows, block?.number, chainTimestamp]);

  const isLoading =
    blockLoading ||
    paramsQuery.isLoading ||
    decimalsQuery.isLoading ||
    oracleProbeQuery.isLoading ||
    feedQuery.isLoading;

  const isError =
    paramsQuery.isError ||
    decimalsQuery.isError ||
    oracleProbeQuery.isError ||
    feedQuery.isError;

  return {
    rows,
    chainBlockNumber: block?.number,
    chainTimestamp,
    isLoading,
    isError,
  };
}
