"use client";

import Link from "next/link";

import { AllocationTable } from "@/components/glass/AllocationTable";
import { FeeDisclosure } from "@/components/glass/FeeDisclosure";
import { NonCustodialBadge } from "@/components/glass/NonCustodialBadge";
import { OracleStatus } from "@/components/glass/OracleStatus";
import { ReservePanel } from "@/components/glass/ReservePanel";
import { VaultHeader } from "@/components/glass/VaultHeader";
import { isConfigured, VAULT_ADDRESS } from "@/config/contracts";

export function GlassDashboard() {
  if (!isConfigured()) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6 text-sm text-amber-100">
        Set <code className="text-amber-200">NEXT_PUBLIC_VAULT_ADDRESS</code> in{" "}
        <code className="text-amber-200">.env.local</code> after deployment.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <VaultHeader />
      <NonCustodialBadge />
      <ReservePanel />
      <AllocationTable />
      <OracleStatus />
      <FeeDisclosure />
      <footer className="border-t border-zinc-800/80 pt-6 text-xs text-zinc-500">
        <p>
          Read-only on-chain dashboard · vault{" "}
          <span className="font-mono text-zinc-400">{VAULT_ADDRESS}</span>
        </p>
        <p className="mt-2">
          <Link href="/vault" className="text-emerald-500 hover:text-emerald-400">
            Deposit / withdraw →
          </Link>
        </p>
      </footer>
    </div>
  );
}
