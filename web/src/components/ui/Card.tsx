import type { ReactNode } from "react";

type CardProps = {
  title?: string;
  children: ReactNode;
  className?: string;
};

export function Card({ title, children, className = "" }: CardProps) {
  return (
    <section
      className={`rounded-xl border border-zinc-800/80 bg-zinc-950/80 backdrop-blur-sm ${className}`}
    >
      {title ? (
        <header className="border-b border-zinc-800/80 px-5 py-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-400">{title}</h2>
        </header>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}
