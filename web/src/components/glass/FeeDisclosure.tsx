"use client";

import { useNonCustodialStatus } from "@/hooks/useNonCustodialStatus";
import { shortenAddress } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";

const BASESCAN = "https://basescan.org/address";

function AddressStat({
  label,
  address,
  isLoading,
}: {
  label: string;
  address: string | undefined;
  isLoading: boolean;
}) {
  return (
    <Stat
      label={label}
      value={
        isLoading ? (
          "—"
        ) : address ? (
          <a
            href={`${BASESCAN}/${address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-base text-emerald-500/90 hover:text-emerald-400"
            title={address}
          >
            {shortenAddress(address, 6)}
          </a>
        ) : (
          "—"
        )
      }
      hint={address ? "On-chain read" : undefined}
    />
  );
}

function SkeletonStats() {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse">
          <div className="h-3 w-24 rounded bg-zinc-800/80" />
          <div className="mt-2 h-7 w-32 rounded bg-zinc-800/60" />
        </div>
      ))}
    </div>
  );
}

export function FeeDisclosure() {
  const {
    performanceFeeLabel,
    managementFeeLabel,
    managementFeeHint,
    managementFee,
    performanceFeeRecipient,
    managementFeeRecipient,
    owner,
    curator,
    isLoading,
  } = useNonCustodialStatus();

  return (
    <Card title="Fee & governance disclosure">
      <p className="mb-5 text-sm text-zinc-400">
        All values read directly from the vault contract — WAD units per morpho-api-reference §5.1.
      </p>

      {isLoading ? (
        <SkeletonStats />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Performance fee"
            value={performanceFeeLabel ?? "—"}
            hint="WAD share of accrued interest"
          />
          <Stat
            label="Management fee"
            value={managementFeeLabel ?? "—"}
            hint={
              managementFee === 0n
                ? managementFeeHint
                : managementFeeHint ?? "WAD per-second on totalAssets"
            }
          />
          <AddressStat
            label="Performance fee recipient"
            address={performanceFeeRecipient}
            isLoading={false}
          />
          <AddressStat
            label="Management fee recipient"
            address={managementFeeRecipient}
            isLoading={false}
          />
        </div>
      )}

      {!isLoading && (owner || curator) ? (
        <div className="mt-6 border-t border-zinc-800/80 pt-5">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
            Governance (on-chain)
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <AddressStat label="Owner" address={owner} isLoading={false} />
            <AddressStat label="Curator" address={curator} isLoading={false} />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
