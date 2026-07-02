"use client";

import { useVaultAllocations, USDC_DECIMALS } from "@/hooks/useVaultAllocations";
import { useVaultOverview } from "@/hooks/useVaultOverview";
import { formatUsd } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { StatusDot } from "@/components/ui/StatusDot";

export function ReservePanel() {
  const { totalAssets, assetSymbol, assetDecimals, isLoading, isError, isLive } =
    useVaultOverview();
  const {
    totalAllocated,
    idle,
    isLoading: allocLoading,
    isError: allocError,
  } = useVaultAllocations();

  const decimals = assetDecimals ?? USDC_DECIMALS;

  const totalLabel =
    totalAssets !== undefined ? formatUsd(totalAssets, decimals) : "—";

  const allocatedLabel =
    totalAllocated !== undefined ? formatUsd(totalAllocated, decimals) : "—";

  const idleLabel = idle !== undefined ? formatUsd(idle, decimals) : "—";

  const panelLoading = isLoading || allocLoading;
  const panelError = isError || allocError;
  const panelLive =
    isLive && totalAllocated !== undefined && idle !== undefined;

  return (
    <Card title="Reserves & liquidity">
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">
          Vault asset balances · read directly from chain
        </p>
        <StatusDot
          status={panelLive ? "green" : panelError ? "red" : panelLoading ? "unknown" : "amber"}
          label={
            panelLive
              ? "Data loaded"
              : panelError
                ? "Read failed"
                : panelLoading
                  ? "Loading…"
                  : "—"
          }
        />
      </div>

      <div className="grid gap-8 sm:grid-cols-3">
        <Stat
          label="Total assets"
          value={panelLoading ? "—" : totalLabel}
          hint={
            assetSymbol
              ? `On-chain totalAssets() · ${assetSymbol}`
              : "On-chain totalAssets()"
          }
        />
        <Stat
          label="Allocated to Morpho"
          value={panelLoading ? "—" : allocatedLabel}
          hint="Sum of expectedSupplyAssets across approved markets"
        />
        <Stat
          label="Idle in vault"
          value={panelLoading ? "—" : idleLabel}
          hint="totalAssets − allocated (unallocated liquidity)"
        />
      </div>
    </Card>
  );
}
