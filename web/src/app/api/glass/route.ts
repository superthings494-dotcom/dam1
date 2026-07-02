import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";

import { vaultV2Abi } from "@/abis/vaultV2";

export const dynamic = "force-dynamic";

const client = createPublicClient({
  chain: base,
  transport: http(
    process.env.NEXT_PUBLIC_BASE_RPC_URL ??
      process.env.BASE_RPC_URL ??
      "https://mainnet.base.org",
  ),
});

export async function GET() {
  const vault = process.env.NEXT_PUBLIC_VAULT_ADDRESS as `0x${string}` | undefined;
  if (!vault) {
    return NextResponse.json({ error: "Vault not configured" }, { status: 503 });
  }

  try {
    const [totalAssets, totalSupply] = await Promise.all([
      client.readContract({ address: vault, abi: vaultV2Abi, functionName: "totalAssets" }),
      client.readContract({ address: vault, abi: vaultV2Abi, functionName: "totalSupply" }),
    ]);

    return NextResponse.json({
      vault,
      totalAssets: totalAssets.toString(),
      totalSupply: totalSupply.toString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "RPC read failed";
    return NextResponse.json({ error: message, vault }, { status: 502 });
  }
}
