/**
 * IMorphoMarketV1AdapterV2 — contracts/lib/vault-v2/src/adapters/interfaces/IMorphoMarketV1AdapterV2.sol
 */
export const morphoMarketAdapterV2Abi = [
  {
    type: "function",
    name: "parentVault",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "expectedSupplyAssets",
    stateMutability: "view",
    inputs: [{ name: "marketId", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "realAssets",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
] as const;
