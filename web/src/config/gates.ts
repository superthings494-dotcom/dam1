import { toFunctionSelector, type Hex } from "viem";

/** Canonical IVaultV2 function signature — selector derived at runtime, not from memory. */
export type GateAbdicationEntry = {
  functionName: string;
  signature: string;
  selector: Hex;
  expectedAbdicated: boolean;
  /** Installed source reference for peer review */
  source: string;
  category: "a-plan-gate" | "fee-adjustable";
};

function entry(
  functionName: string,
  signature: string,
  expectedAbdicated: boolean,
  source: string,
  category: GateAbdicationEntry["category"],
): GateAbdicationEntry {
  return {
    functionName,
    signature,
    selector: toFunctionSelector(signature),
    expectedAbdicated,
    source,
    category,
  };
}

/**
 * A-plan: 5 gate/registry selectors permanently abdicated at deploy.
 * @see contracts/script/config/DamVaultConfig.sol:118–124
 * @see contracts/script/CheckAbdication.s.sol
 */
export const GATE_ABDICATION_ENTRIES: readonly GateAbdicationEntry[] = [
  entry(
    "setAdapterRegistry",
    "setAdapterRegistry(address)",
    true,
    "IVaultV2.sol:73 · DamVaultConfig.sol:119",
    "a-plan-gate",
  ),
  entry(
    "setReceiveSharesGate",
    "setReceiveSharesGate(address)",
    true,
    "IVaultV2.sol:69 · DamVaultConfig.sol:121",
    "a-plan-gate",
  ),
  entry(
    "setSendSharesGate",
    "setSendSharesGate(address)",
    true,
    "IVaultV2.sol:70 · DamVaultConfig.sol:122",
    "a-plan-gate",
  ),
  entry(
    "setReceiveAssetsGate",
    "setReceiveAssetsGate(address)",
    true,
    "IVaultV2.sol:71 · DamVaultConfig.sol:123",
    "a-plan-gate",
  ),
  entry(
    "setSendAssetsGate",
    "setSendAssetsGate(address)",
    true,
    "IVaultV2.sol:72 · DamVaultConfig.sol:124",
    "a-plan-gate",
  ),
] as const;

/** Fee selectors intentionally NOT abdicated — curator can still adjust fees. */
export const FEE_ADJUSTABILITY_ENTRIES: readonly GateAbdicationEntry[] = [
  entry(
    "setPerformanceFee",
    "setPerformanceFee(uint256)",
    false,
    "IVaultV2.sol:79 · CheckAbdication.s.sol",
    "fee-adjustable",
  ),
  entry(
    "setManagementFee",
    "setManagementFee(uint256)",
    false,
    "IVaultV2.sol:80 · CheckAbdication.s.sol",
    "fee-adjustable",
  ),
] as const;

export const ALL_ABDICATION_ENTRIES: readonly GateAbdicationEntry[] = [
  ...GATE_ABDICATION_ENTRIES,
  ...FEE_ADJUSTABILITY_ENTRIES,
] as const;

/** Tooltip copy — only claims what on-chain abdicated() reads prove. */
export const GATES_LOCKED_VERIFIED_TOOLTIP =
  "5 config-gate selectors return abdicated=true on-chain. This proves these specific parameters cannot be changed. It does not itself prove the absence of other privileged paths.";
