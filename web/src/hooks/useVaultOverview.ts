"use client";

import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import type { Address } from "viem";

import { erc20Abi } from "@/abis/erc20";
import { vaultV2Abi } from "@/abis/vaultV2";
import { isConfigured, VAULT_ADDRESS } from "@/config/contracts";

/** On-chain vault overview fields (all sourced from RPC reads). */
export type VaultOverview = {
  name: string | undefined;
  symbol: string | undefined;
  decimals: number | undefined;
  asset: Address | undefined;
  assetSymbol: string | undefined;
  assetDecimals: number | undefined;
  totalAssets: bigint | undefined;
  totalSupply: bigint | undefined;
  performanceFee: bigint | undefined;
  managementFee: bigint | undefined;
  performanceFeeRecipient: Address | undefined;
  owner: Address | undefined;
  curator: Address | undefined;
  adapterRegistry: Address | undefined;
};

export type UseVaultOverviewResult = VaultOverview & {
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
  /** True when vault (+ asset token) reads completed without failure. */
  isLive: boolean;
};

/**
 * Reads vault overview from Base mainnet in two multicall batches:
 * 1) All vault fields (single useReadContracts / multicall round trip)
 * 2) Underlying asset ERC-20 symbol + decimals (after asset() is known)
 */
export function useVaultOverview(): UseVaultOverviewResult {
  const enabled = isConfigured();

  const vaultQuery = useReadContracts({
    contracts: [
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "name" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "symbol" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "decimals" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "asset" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "totalAssets" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "totalSupply" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "performanceFee" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "managementFee" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "performanceFeeRecipient" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "owner" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "curator" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "adapterRegistry" },
    ],
    query: { enabled },
  });

  const assetAddress = vaultQuery.data?.[3]?.result as Address | undefined;
  const assetReady = Boolean(assetAddress && assetAddress !== "0x0000000000000000000000000000000000000000");

  const assetQuery = useReadContracts({
    contracts: [
      { address: assetAddress!, abi: erc20Abi, functionName: "symbol" },
      { address: assetAddress!, abi: erc20Abi, functionName: "decimals" },
    ],
    query: { enabled: enabled && assetReady },
  });

  const overview = useMemo((): VaultOverview => {
    const [
      name,
      symbol,
      decimals,
      asset,
      totalAssets,
      totalSupply,
      performanceFee,
      managementFee,
      performanceFeeRecipient,
      owner,
      curator,
      adapterRegistry,
    ] = vaultQuery.data?.map((r) => r.result) ?? [];

    const [assetSymbol, assetDecimalsRaw] = assetQuery.data?.map((r) => r.result) ?? [];

    return {
      name: name as string | undefined,
      symbol: symbol as string | undefined,
      decimals: decimals !== undefined ? Number(decimals) : undefined,
      asset: asset as Address | undefined,
      assetSymbol: assetSymbol as string | undefined,
      assetDecimals: assetDecimalsRaw !== undefined ? Number(assetDecimalsRaw) : undefined,
      totalAssets: totalAssets as bigint | undefined,
      totalSupply: totalSupply as bigint | undefined,
      performanceFee: performanceFee as bigint | undefined,
      managementFee: managementFee as bigint | undefined,
      performanceFeeRecipient: performanceFeeRecipient as Address | undefined,
      owner: owner as Address | undefined,
      curator: curator as Address | undefined,
      adapterRegistry: adapterRegistry as Address | undefined,
    };
  }, [vaultQuery.data, assetQuery.data]);

  const vaultCallFailed = vaultQuery.data?.some((r) => r.status === "failure") ?? false;
  const assetCallFailed = assetQuery.data?.some((r) => r.status === "failure") ?? false;

  const isLoading =
    vaultQuery.isLoading || (assetReady && assetQuery.isLoading);
  const isError = vaultQuery.isError || assetQuery.isError || vaultCallFailed || assetCallFailed;
  const error = (vaultQuery.error ?? assetQuery.error ?? null) as Error | null;

  const isLive =
    enabled &&
    !isLoading &&
    !isError &&
    overview.name !== undefined &&
    overview.totalAssets !== undefined &&
    (!assetReady || overview.assetSymbol !== undefined);

  const refetch = () => {
    void vaultQuery.refetch();
    void assetQuery.refetch();
  };

  return {
    ...overview,
    isLoading,
    isError,
    error,
    refetch,
    isLive,
  };
}
