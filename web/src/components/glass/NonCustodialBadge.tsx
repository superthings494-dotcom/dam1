"use client";

import { Check, Lock, ShieldAlert, ShieldCheck } from "lucide-react";

import { useNonCustodialStatus } from "@/hooks/useNonCustodialStatus";
import { shortenAddress } from "@/lib/format";
import { GATES_LOCKED_VERIFIED_TOOLTIP } from "@/config/gates";
import { Card } from "@/components/ui/Card";
import { StatusDot } from "@/components/ui/StatusDot";

const BASESCAN = "https://basescan.org/address";

function AddressLink({ address, label }: { address: string; label: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className="text-xs uppercase tracking-wide text-zinc-500">{label}</span>
      <a
        href={`${BASESCAN}/${address}`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-mono text-sm text-emerald-500/90 hover:text-emerald-400"
        title={address}
      >
        {shortenAddress(address, 6)}
      </a>
    </div>
  );
}

function SkeletonBlock() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="h-8 w-48 rounded bg-zinc-800/80" />
      <div className="h-4 w-full rounded bg-zinc-800/60" />
      <div className="h-4 w-full rounded bg-zinc-800/60" />
    </div>
  );
}

export function NonCustodialBadge() {
  const {
    abdicationRows,
    gatesPermanentlyLocked,
    feesAdjustable,
    owner,
    curator,
    adapterRegistry,
    gatesOpen,
    isLoading,
  } = useNonCustodialStatus();

  const gateRows = abdicationRows.filter((r) => r.category === "a-plan-gate");
  const feeRows = abdicationRows.filter((r) => r.category === "fee-adjustable");
  const hasCritical = abdicationRows.some((r) => r.severity === "critical");

  return (
    <Card title="Non-custodial proof (A-plan)">
      {isLoading ? (
        <SkeletonBlock />
      ) : (
        <>
          <div className="flex flex-wrap items-start gap-3">
            <div
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                gatesPermanentlyLocked
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : hasCritical
                    ? "border-red-500/50 bg-red-500/10 text-red-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-400"
              }`}
              title={GATES_LOCKED_VERIFIED_TOOLTIP}
            >
              {gatesPermanentlyLocked ? (
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
              ) : hasCritical ? (
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
              ) : (
                <Lock className="h-4 w-4 shrink-0" aria-hidden />
              )}
              <span>
                {gatesPermanentlyLocked
                  ? "Gates permanently locked ✓"
                  : hasCritical
                    ? "Gate abdication mismatch"
                    : "Gate verification incomplete"}
              </span>
            </div>
            <StatusDot
              status={gatesPermanentlyLocked ? "green" : hasCritical ? "red" : "amber"}
              label="5 gate selectors abdicated"
            />
            <StatusDot
              status={feesAdjustable ? "green" : "amber"}
              label="Fees still adjustable"
            />
            {gatesOpen !== undefined ? (
              <StatusDot
                status={gatesOpen ? "green" : "amber"}
                label="Gate contracts open (0x0)"
              />
            ) : null}
          </div>

          <p
            className="mt-3 cursor-help border-l-2 border-zinc-700 pl-3 text-xs leading-relaxed text-zinc-500"
            title={GATES_LOCKED_VERIFIED_TOOLTIP}
          >
            {GATES_LOCKED_VERIFIED_TOOLTIP}
          </p>

          <div className="mt-5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
              Active roles (on-chain)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {owner ? (
                <AddressLink address={owner} label="Owner" />
              ) : (
                <span className="text-sm text-zinc-500">Owner —</span>
              )}
              {curator ? (
                <AddressLink address={curator} label="Curator" />
              ) : (
                <span className="text-sm text-zinc-500">Curator —</span>
              )}
            </div>
            {adapterRegistry ? (
              <p className="mt-3 text-xs text-zinc-500">
                adapterRegistry(){" "}
                <a
                  href={`${BASESCAN}/${adapterRegistry}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-zinc-400 hover:text-zinc-300"
                >
                  {shortenAddress(adapterRegistry, 6)}
                </a>
              </p>
            ) : null}
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
                  <th className="pb-2 pr-3 font-medium">Function</th>
                  <th className="pb-2 pr-3 font-medium">Selector</th>
                  <th className="pb-2 font-medium text-center">abdicated()</th>
                </tr>
              </thead>
              <tbody>
                {gateRows.map((row) => (
                  <AbdicationTableRow key={row.selector} row={row} />
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-xs text-zinc-500">Fee selectors (expected abdicated = false)</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <tbody>
                {feeRows.map((row) => (
                  <AbdicationTableRow key={row.selector} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}

function AbdicationTableRow({
  row,
}: {
  row: {
    functionName: string;
    selector: string;
    expectedAbdicated: boolean;
    actual: boolean | undefined;
    readFailed: boolean;
    severity: "ok" | "warn" | "critical";
    ok: boolean;
  };
}) {
  const rowClass =
    row.severity === "critical"
      ? "bg-red-950/30 text-red-200"
      : row.severity === "warn"
        ? "text-zinc-400"
        : "text-zinc-200";

  return (
    <tr className={`border-b border-zinc-800/60 ${rowClass}`}>
      <td className="py-2.5 pr-3 font-mono text-xs">{row.functionName}</td>
      <td className="py-2.5 pr-3 font-mono text-xs text-zinc-500">{row.selector}</td>
      <td className="py-2.5 text-center">
        {row.readFailed ? (
          <span className="text-amber-400/90" title="Read failed">
            —
          </span>
        ) : (
          <span className="inline-flex items-center justify-center gap-1.5">
            {row.ok ? (
              <Check className="h-4 w-4 text-emerald-500" aria-hidden />
            ) : row.severity === "critical" ? (
              <ShieldAlert className="h-4 w-4 text-red-500" aria-hidden />
            ) : (
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
            )}
            <span className="font-mono text-xs">
              {String(row.actual)} (exp {String(row.expectedAbdicated)})
            </span>
          </span>
        )}
      </td>
    </tr>
  );
}
