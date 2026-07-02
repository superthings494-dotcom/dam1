import {
  createPublicClient,
  http,
  parseAbiItem,
  type Address,
} from "viem";
import { base } from "viem/chains";

import { REORG_DEPTH } from "./pointsConfig.js";

const depositEvent = parseAbiItem(
  "event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares)",
);
const withdrawEvent = parseAbiItem(
  "event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares)",
);

const erc20DecimalsAbi = [
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

const vaultAssetAbi = [
  {
    type: "function",
    name: "asset",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
] as const;

export function getVaultAddress(): Address {
  const vault = process.env.VAULT_ADDRESS;
  if (!vault) throw new Error("VAULT_ADDRESS required");
  return vault as Address;
}

export function getBackfillFromBlock(): bigint {
  const raw = process.env.BACKFILL_FROM_BLOCK ?? process.env.START_BLOCK;
  if (!raw) throw new Error("BACKFILL_FROM_BLOCK (or START_BLOCK) required for initial backfill");
  return BigInt(raw);
}

export function createClientFromEnv() {
  const rpc = process.env.BASE_RPC_URL;
  if (!rpc) throw new Error("BASE_RPC_URL required");
  return createPublicClient({ chain: base, transport: http(rpc) });
}

/** Read underlying asset decimals() — never hardcode USDC decimals */
export async function fetchAssetDecimals(
  client: ReturnType<typeof createClientFromEnv>,
  vault: Address,
): Promise<number> {
  const asset = await client.readContract({
    address: vault,
    abi: vaultAssetAbi,
    functionName: "asset",
  });
  const decimals = await client.readContract({
    address: asset,
    abi: erc20DecimalsAbi,
    functionName: "decimals",
  });
  return Number(decimals);
}

export async function getFinalizedHead(client: ReturnType<typeof createClientFromEnv>): Promise<bigint> {
  const latest = await client.getBlockNumber();
  return latest > BigInt(REORG_DEPTH) ? latest - BigInt(REORG_DEPTH) : 0n;
}

export type ParsedEvent = {
  wallet: string;
  event_type: "deposit" | "withdraw";
  assets: bigint;
  shares: bigint;
  block: bigint;
  blockHash: string;
  txHash: string;
  logIndex: number;
  ts: Date;
};

export async function fetchDepositWithdrawLogs(
  client: ReturnType<typeof createClientFromEnv>,
  vault: Address,
  fromBlock: bigint,
  toBlock: bigint,
): Promise<ParsedEvent[]> {
  const [deposits, withdraws] = await Promise.all([
    client.getLogs({ address: vault, event: depositEvent, fromBlock, toBlock }),
    client.getLogs({ address: vault, event: withdrawEvent, fromBlock, toBlock }),
  ]);

  const parsed: ParsedEvent[] = [];
  const blockCache = new Map<bigint, { hash: string; ts: Date }>();

  async function blockMeta(n: bigint) {
    let cached = blockCache.get(n);
    if (!cached) {
      const block = await client.getBlock({ blockNumber: n });
      cached = { hash: block.hash ?? "0x", ts: new Date(Number(block.timestamp) * 1000) };
      blockCache.set(n, cached);
    }
    return cached;
  }

  for (const log of deposits) {
    const meta = await blockMeta(log.blockNumber);
    parsed.push({
      wallet: log.args.owner!.toLowerCase(),
      event_type: "deposit",
      assets: log.args.assets!,
      shares: log.args.shares!,
      block: log.blockNumber,
      blockHash: meta.hash,
      txHash: log.transactionHash!,
      logIndex: log.logIndex!,
      ts: meta.ts,
    });
  }

  for (const log of withdraws) {
    const meta = await blockMeta(log.blockNumber);
    parsed.push({
      wallet: log.args.owner!.toLowerCase(),
      event_type: "withdraw",
      assets: log.args.assets!,
      shares: log.args.shares!,
      block: log.blockNumber,
      blockHash: meta.hash,
      txHash: log.transactionHash!,
      logIndex: log.logIndex!,
      ts: meta.ts,
    });
  }

  parsed.sort((a, b) => {
    if (a.block !== b.block) return a.block < b.block ? -1 : 1;
    return a.logIndex - b.logIndex;
  });

  return parsed;
}

export { depositEvent, withdrawEvent };
