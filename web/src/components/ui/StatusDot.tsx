import type { HealthStatus } from "@/lib/health";

const styles: Record<HealthStatus, string> = {
  green: "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]",
  amber: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]",
  red: "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]",
  unknown: "bg-zinc-600",
};

type StatusDotProps = {
  status: HealthStatus;
  label?: string;
};

export function StatusDot({ status, label }: StatusDotProps) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-block h-2 w-2 rounded-full ${styles[status]}`} aria-hidden />
      {label ? <span className="text-xs text-zinc-400">{label}</span> : null}
    </span>
  );
}
