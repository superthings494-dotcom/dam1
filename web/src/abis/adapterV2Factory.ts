/**
 * IMorphoMarketV1AdapterV2Factory — contracts/lib/vault-v2/src/adapters/interfaces/IMorphoMarketV1AdapterV2Factory.sol
 */
export const adapterV2FactoryAbi = [
  {
    type: "function",
    name: "morphoMarketV1AdapterV2",
    stateMutability: "view",
    inputs: [{ name: "parentVault", type: "address" }],
    outputs: [{ type: "address" }],
  },
] as const;
