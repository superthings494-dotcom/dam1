"use client";

import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import type { Address } from "viem";

import { vaultV2Abi } from "@/abis/vaultV2";
import { vaultV2ExtendedReadAbi } from "@/abis/vaultV2Extended";
import { isConfigured, VAULT_ADDRESS } from "@/config/contracts";
import {
  ALL_ABDICATION_ENTRIES,
  FEE_ADJUSTABILITY_ENTRIES,
  GATE_ABDICATION_ENTRIES,
  type GateAbdicationEntry,
} from "@/config/gates";
import { formatManagementFee, formatWadFee } from "@/lib/format";

const vaultReadAbi = [...vaultV2Abi, ...vaultV2ExtendedReadAbi] as const;
const ZERO = "0x0000000000000000000000000000000000000000" as Address;

export type AbdicationRow = {
  functionName: string;
  selector: `0x${string}`;
  signature: string;
  source: string;
  expectedAbdicated: boolean;
  category: GateAbdicationEntry["category"];
  actual: boolean | undefined;
  readFailed: boolean;
  ok: boolean;
  severity: "ok" | "warn" | "critical";
};

export type UseNonCustodialStatusResult = {
  abdicationRows: AbdicationRow[];
  gatesPermanentlyLocked: boolean;
  feesAdjustable: boolean;
  owner: Address | undefined;
  curator: Address | undefined;
  adapterRegistry: Address | undefined;
  gatesOpen: boolean | undefined;
  performanceFee: bigint | undefined;
  managementFee: bigint | undefined;
  performanceFeeRecipient: Address | undefined;
  managementFeeRecipient: Address | undefined;
  performanceFeeLabel: string | undefined;
  managementFeeLabel: string | undefined;
  managementFeeHint: string | undefined;
  isLoading: boolean;
  isError: boolean;
};

function callOk(result: { status: string } | undefined): boolean {
  return result?.status === "success";
}

function rowSeverity(
  entry: GateAbdicationEntry,
  actual: boolean | undefined,
  readFailed: boolean,
): AbdicationRow["severity"] {
  if (readFailed || actual === undefined) return "warn";
  if (entry.category === "a-plan-gate" && entry.expectedAbdicated && !actual) {
    return "critical";
  }
  if (actual !== entry.expectedAbdicated) return "warn";
  return "ok";
}

/**
 * Abdication, governance, and fee reads (read-only).
 * @see contracts/docs/morpho-api-reference.md §5.1, IVaultV2.sol
 */
export function useNonCustodialStatus(): UseNonCustodialStatusResult {
  const enabled = isConfigured();

  const batchA = useMemo(
    () => [
      ...ALL_ABDICATION_ENTRIES.map((e) => ({
        address: VAULT_ADDRESS,
        abi: vaultReadAbi,
        functionName: "abdicated" as const,
        args: [e.selector] as const,
      })),
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "owner" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "curator" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "adapterRegistry" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "receiveSharesGate" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "sendSharesGate" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "receiveAssetsGate" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "sendAssetsGate" as const },
    ],
    [],
  );

  const batchB = useMemo(
    () => [
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "performanceFee" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "managementFee" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "performanceFeeRecipient" as const },
      { address: VAULT_ADDRESS, abi: vaultReadAbi, functionName: "managementFeeRecipient" as const },
    ],
    [],
  );

  const queryA = useReadContracts({
    contracts: batchA,
    allowFailure: true,
    query: { enabled },
  });

  const queryB = useReadContracts({
    contracts: batchB,
    allowFailure: true,
    query: { enabled },
  });

  const abdicationOffset = ALL_ABDICATION_ENTRIES.length;

  const abdicationRows: AbdicationRow[] = useMemo(() => {
    return ALL_ABDICATION_ENTRIES.map((entry, i) => {
      const result = queryA.data?.[i];
      const readFailed = !callOk(result);
      const actual = readFailed ? undefined : (result?.result as boolean | undefined);
      const ok = !readFailed && actual === entry.expectedAbdicated;
      return {
        functionName: entry.functionName,
        selector: entry.selector,
        signature: entry.signature,
        source: entry.source,
        expectedAbdicated: entry.expectedAbdicated,
        category: entry.category,
        actual,
        readFailed,
        ok,
        severity: rowSeverity(entry, actual, readFailed),
      };
    });
  }, [queryA.data]);

  const owner = callOk(queryA.data?.[abdicationOffset])
    ? (queryA.data?.[abdicationOffset]?.result as Address | undefined)
    : undefined;
  const curator = callOk(queryA.data?.[abdicationOffset + 1])
    ? (queryA.data?.[abdicationOffset + 1]?.result as Address | undefined)
    : undefined;
  const adapterRegistry = callOk(queryA.data?.[abdicationOffset + 2])
    ? (queryA.data?.[abdicationOffset + 2]?.result as Address | undefined)
    : undefined;

  const gateAddrs = [0, 1, 2, 3].map((j) => {
    const r = queryA.data?.[abdicationOffset + 3 + j];
    return callOk(r) ? (r?.result as Address | undefined) : undefined;
  });

  const gatesOpen =
    gateAddrs.every((a) => a !== undefined) &&
    gateAddrs.every((a) => a?.toLowerCase() === ZERO.toLowerCase())
      ? true
      : gateAddrs.some((a) => a === undefined)
        ? undefined
        : false;

  const gateRows = abdicationRows.filter((r) => r.category === "a-plan-gate");
  const feeRows = abdicationRows.filter((r) => r.category === "fee-adjustable");

  const gatesPermanentlyLocked =
    gateRows.length === GATE_ABDICATION_ENTRIES.length &&
    gateRows.every((r) => !r.readFailed && r.actual === true);

  const feesAdjustable =
    feeRows.length === FEE_ADJUSTABILITY_ENTRIES.length &&
    feeRows.every((r) => !r.readFailed && r.actual === false);

  const performanceFee = callOk(queryB.data?.[0])
    ? (queryB.data?.[0]?.result as bigint | undefined)
    : undefined;
  const managementFee = callOk(queryB.data?.[1])
    ? (queryB.data?.[1]?.result as bigint | undefined)
    : undefined;
  const performanceFeeRecipient = callOk(queryB.data?.[2])
    ? (queryB.data?.[2]?.result as Address | undefined)
    : undefined;
  const managementFeeRecipient = callOk(queryB.data?.[3])
    ? (queryB.data?.[3]?.result as Address | undefined)
    : undefined;

  const performanceFeeLabel =
    performanceFee !== undefined ? formatWadFee(performanceFee) : undefined;
  const mgmtFormatted =
    managementFee !== undefined ? formatManagementFee(managementFee) : undefined;

  return {
    abdicationRows,
    gatesPermanentlyLocked,
    feesAdjustable,
    owner,
    curator,
    adapterRegistry,
    gatesOpen,
    performanceFee,
    managementFee,
    performanceFeeRecipient,
    managementFeeRecipient,
    performanceFeeLabel,
    managementFeeLabel: mgmtFormatted?.label,
    managementFeeHint: mgmtFormatted?.hint,
    isLoading: queryA.isLoading || queryB.isLoading,
    isError: queryA.isError || queryB.isError,
  };
}
