/** Approved markets for read-only allocation UI (ids verified on-chain via idToMarketParams). */
import type { Address, Hex } from "viem";

export const USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;
export const USDC_DECIMALS = 6;
export const ADAPTER_REGISTRY = "0x5C2531Cbd2cf112Cf687da3Cd536708aDd7DB10a" as Address;
export const PERFORMANCE_FEE_WAD = 100_000_000_000_000_000n;

export type ApprovedMarket = {
  id: Hex;
  label: string;
  collateralSymbol: string;
  /** Display label only — oracle address verified on-chain (Morpho idToMarketParams). */
  oracleLabel: string;
  /** Verified via cast idToMarketParams(marketId) on Base mainnet. */
  oracleAddress: Address;
  /** Cross-check against idToMarketParams().collateralToken */
  collateralAddress: Address;
  collateralDecimals: number;
  fallbackCap?: bigint;
};

export const approvedMarkets: readonly ApprovedMarket[] = [
  {
    id: "0x9103c3b4e834476c9a62ea009ba2c884ee42e94e6e314a26f04d312434191836",
    label: "cbBTC / USDC",
    collateralSymbol: "cbBTC",
    oracleLabel: "Morpho oracle (cbBTC/USDC)",
    oracleAddress: "0x663BECd10daE6C4A3Dcd89F1d76c1174199639B9",
    collateralAddress: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
    collateralDecimals: 8,
    fallbackCap: 500_000_000_000n,
  },
  {
    id: "0xa066f3893b780833699043f824e5bb88b8df039886f524f62b9a1ac83cb7f1f0",
    label: "wstETH / USDC",
    collateralSymbol: "wstETH",
    oracleLabel: "Morpho oracle (wstETH/USDC)",
    oracleAddress: "0x957e76d8f2D3ab0B4f342cd5f4b03A6f6eF2ce5F",
    collateralAddress: "0xc1CBa3fCea344f92D9239c08C0568f6F2F0ee452",
    collateralDecimals: 18,
    fallbackCap: 250_000_000_000n,
  },
] as const;

/** @deprecated Use approvedMarkets */
export const MARKETS = approvedMarkets;

export const ADAPTER_ADDRESS = (process.env.NEXT_PUBLIC_ADAPTER_ADDRESS ?? "") as Address;

/** Per-feed Chainlink heartbeat SLA — key = feed contract address. Omit until sourceUrl verified. */
export type ChainlinkFeedHeartbeat = {
  heartbeatSec: number;
  /** Chainlink feed docs page — required for color SLA */
  sourceUrl: string;
};

/**
 * Feed heartbeat thresholds for oracle freshness color dots.
 * Only add entries with verified Chainlink feed page URLs.
 * Feeds not listed → age shown, grey dot ("age shown, no SLA").
 */
export const chainlinkFeedHeartbeats: Partial<Record<Address, ChainlinkFeedHeartbeat>> = {
  // TODO: verify heartbeat from Chainlink docs before enabling green/amber SLA
  // "0x64c911996D3c6aC71f9b455B1E8E7266BcbD848F": {
  //   heartbeatSec: 3600,
  //   sourceUrl: "https://data.chain.link/feeds/base/base/btc-usd", // source: Chainlink feed page
  // },
};
