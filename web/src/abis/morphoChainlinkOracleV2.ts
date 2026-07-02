/**
 * MorphoChainlinkOracleV2 feed-discovery getters — cast-verified, NOT vendored in contracts/lib/.
 *
 * Verification (Base mainnet):
 *   block: 48083164  (cast --block 48083164)
 *   timestamp: 1782955675
 *   cbBTC oracle 0x663BECd10daE6C4A3Dcd89F1d76c1174199639B9 — BASE_FEED_1() succeeds
 *   wstETH oracle 0x957e76d8f2D3ab0B4f342cd5f4b03A6f6eF2ce5F — BASE_FEED_1/2, QUOTE_FEED_1 succeed
 *
 * NOT a Morpho-guaranteed interface — only present on MorphoChainlinkOracleV2 deployments.
 * See contracts/docs/morpho-api-reference.md §11.3
 */
export const morphoChainlinkOracleV2Abi = [
  {
    type: "function",
    name: "BASE_FEED_1",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "BASE_FEED_2",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "QUOTE_FEED_1",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "QUOTE_FEED_2",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
] as const;

export const ORACLE_FEED_GETTER_NAMES = [
  "BASE_FEED_1",
  "BASE_FEED_2",
  "QUOTE_FEED_1",
  "QUOTE_FEED_2",
] as const;

export type OracleFeedGetterName = (typeof ORACLE_FEED_GETTER_NAMES)[number];
