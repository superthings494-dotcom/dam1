import { AllocationTable } from "@/components/glass/AllocationTable";
import { FeeDisclosure } from "@/components/glass/FeeDisclosure";
import { NonCustodialBadge } from "@/components/glass/NonCustodialBadge";
import { OracleStatus } from "@/components/glass/OracleStatus";
import { ReservePanel } from "@/components/glass/ReservePanel";
import { RewardsPanel } from "@/components/glass/RewardsPanel";
import { VaultHeader } from "@/components/glass/VaultHeader";

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <VaultHeader />
      <div className="mt-8 space-y-6">
        <ReservePanel />
        <AllocationTable />
        <OracleStatus />
        <NonCustodialBadge />
        <FeeDisclosure />
        <RewardsPanel />
      </div>
    </main>
  );
}
