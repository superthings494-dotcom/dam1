import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";

import type { MorphoMarketParams } from "@/abis/morpho";

/** WAD = 1e18 — ConstantsLib.sol:5 (vault-v2 @ 549b113). */
export const WAD = 10n ** 18n;

export function adapterCapId(adapter: Address): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "address" }],
      ["this", adapter],
    ),
  );
}

export function collateralCapId(collateralToken: Address): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "address" }],
      ["collateralToken", collateralToken],
    ),
  );
}

export function marketCapId(adapter: Address, params: MorphoMarketParams): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "string" },
        { type: "address" },
        {
          type: "tuple",
          components: [
            { type: "address", name: "loanToken" },
            { type: "address", name: "collateralToken" },
            { type: "address", name: "oracle" },
            { type: "address", name: "irm" },
            { type: "uint256", name: "lltv" },
          ],
        },
      ],
      ["this/marketParams", adapter, params],
    ),
  );
}

export function sumAllocations(values: readonly bigint[]): bigint {
  return values.reduce((acc, v) => acc + v, 0n);
}

/**
 * Binding cap enforced on allocate: min(absoluteCap, totalAssets × relativeCap / WAD).
 * When relativeCap == WAD, only absoluteCap binds (VaultV2.sol:594–596).
 * UI uses totalAssets() instead of transient firstTotalAssets (VaultV2.sol:57, 224).
 */
export function bindingCap(
  absoluteCap: bigint,
  relativeCap: bigint,
  totalAssets: bigint,
): bigint {
  if (absoluteCap === 0n) return 0n;
  if (relativeCap >= WAD) return absoluteCap;
  const relativeLimit = (totalAssets * relativeCap) / WAD;
  return absoluteCap < relativeLimit ? absoluteCap : relativeLimit;
}
