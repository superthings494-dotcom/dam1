/**
 * Backward-compatible re-export shim.
 * ReservePanel still imports from here; migrate in a follow-up PR.
 */
export {
  useAllocations as useVaultAllocations,
  USDC_DECIMALS,
  type AllocationRow,
  type AllocationStatus,
  type UseAllocationsResult as UseVaultAllocationsResult,
} from "./useAllocations";
