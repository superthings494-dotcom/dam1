import type { ReactNode } from "react";

type StatProps = {
  label: string;
  value: ReactNode;
  hint?: string;
};

export function Stat({ label, value, hint }: StatProps) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-100">{value}</p>
      {hint ? <p className="mt-1 text-xs text-zinc-500">{hint}</p> : null}
    </div>
  );
}
