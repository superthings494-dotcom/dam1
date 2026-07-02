import Link from "next/link";

export default function RestrictedPage() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-2xl font-semibold">Region restricted</h1>
      <p className="mt-4 text-zinc-400">
        DAM is not available to users in the United States or Republic of Korea via this interface.
        IP geo-blocking is a risk-reduction layer only and may be circumvented; it is not legal advice.
      </p>
      <Link href="/" className="mt-8 inline-block text-sm text-emerald-500">
        Return home
      </Link>
    </main>
  );
}
