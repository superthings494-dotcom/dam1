"use client";

import { useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits } from "viem";
import { vaultV2WriteAbi } from "@/abis/vaultV2Extended";
import { erc20Abi } from "@/abis/erc20";
import { erc20WriteAbi } from "@/abis/erc20Write";
import { VAULT_ADDRESS } from "@/config/contracts";
import { USDC_ADDRESS } from "@/config/markets";

export function DepositPanel() {
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const { writeContract, data: hash, isPending } = useWriteContract();
  const { isLoading: confirming } = useWaitForTransactionReceipt({ hash });

  const { data: allowance } = useReadContract({
    address: USDC_ADDRESS,
    abi: [...erc20Abi, ...erc20WriteAbi],
    functionName: "allowance",
    args: address && VAULT_ADDRESS ? [address, VAULT_ADDRESS] : undefined,
    query: { enabled: Boolean(USDC_ADDRESS && VAULT_ADDRESS && address) },
  });

  const parsed = amount ? parseUnits(amount, 6) : 0n;
  const needsApproval = allowance !== undefined && parsed > allowance;

  async function deposit() {
    if (!address || !VAULT_ADDRESS || !USDC_ADDRESS || !amount) return;
    const value = parseUnits(amount, 6);
    if (needsApproval) {
      writeContract({
        address: USDC_ADDRESS,
        abi: [...erc20Abi, ...erc20WriteAbi],
        functionName: "approve",
        args: [VAULT_ADDRESS, value],
      });
      return;
    }
    writeContract({
      address: VAULT_ADDRESS,
      abi: vaultV2WriteAbi,
      functionName: "deposit",
      args: [value, address],
    });
  }

  if (!VAULT_ADDRESS || !USDC_ADDRESS) {
    return null;
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6">
      <h3 className="text-lg font-medium text-zinc-100">Deposit USDC</h3>
      <input
        className="mt-4 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
        placeholder="Amount (USDC)"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <button
        disabled={!address || isPending || confirming || !amount}
        onClick={deposit}
        className="mt-4 w-full rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {!address ? "Connect wallet" : needsApproval ? "Approve USDC" : isPending || confirming ? "Confirming…" : "Deposit"}
      </button>
    </div>
  );
}
