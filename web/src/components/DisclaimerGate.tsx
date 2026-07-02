"use client";

import { useEffect, useState } from "react";

const KEY = "dam_disclaimer_accepted";

export function DisclaimerGate({ children }: { children: React.ReactNode }) {
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    setAccepted(localStorage.getItem(KEY) === "1");
  }, []);

  if (!accepted) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-zinc-800 bg-zinc-950 p-8 text-zinc-100">
        <h2 className="text-xl font-semibold">Non-custodial disclaimer</h2>
        <p className="mt-4 text-sm text-zinc-400">
          DAM is a non-custodial interface to Morpho Vault V2. You retain control of your wallet.
          DeFi involves smart contract and market risk. This is not investment advice.
        </p>
        <button
          className="mt-6 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          onClick={() => {
            localStorage.setItem(KEY, "1");
            setAccepted(true);
          }}
        >
          I understand — continue
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
