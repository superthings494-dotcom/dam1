import Link from "next/link";
import { DisclaimerGate } from "@/components/DisclaimerGate";
import { DepositPanel } from "@/components/DepositPanel";
import { PointsCard } from "@/components/PointsCard";
import { GlassVault } from "@/components/GlassVault";
import { SiteHeader } from "@/components/SiteHeader";

export default function VaultPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <SiteHeader />
      <Link href="/" className="mb-6 inline-block text-sm text-zinc-500 hover:text-zinc-300">
        ← Glass dashboard
      </Link>
      <DisclaimerGate>
        <div className="space-y-6">
          <h1 className="text-2xl font-semibold">damUSDC Vault</h1>
          <GlassVault />
          <DepositPanel />
          <PointsCard />
        </div>
      </DisclaimerGate>
    </main>
  );
}
