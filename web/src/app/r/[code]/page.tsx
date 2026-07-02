import Link from "next/link";

export default function ReferralLanding({ params }: { params: { code: string } }) {
  return (
    <main className="mx-auto max-w-lg px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">You were invited to DAM</h1>
      <p className="mt-4 text-zinc-400">Referral code: {params.code.toUpperCase()}</p>
      <Link href="/vault" className="mt-8 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm text-white">
        Connect wallet & deposit
      </Link>
    </main>
  );
}
