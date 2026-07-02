import Link from "next/link";

async function fetchGlass() {
  const base = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000";
  try {
    const res = await fetch(`${base}/api/glass`, { next: { revalidate: 30 } });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function GlassPage() {
  const data = await fetchGlass();
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <Link href="/vault" className="text-sm text-zinc-500">
        ← Back
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Glass — on-chain read</h1>
      <pre className="mt-6 overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs text-zinc-300">
        {JSON.stringify(data, null, 2)}
      </pre>
    </main>
  );
}
