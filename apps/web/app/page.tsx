import { isApiLive } from "../lib/liveness";

export const dynamic = "force-dynamic";

export default async function Home() {
  const apiLive = await isApiLive();

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16 sm:px-12">
      <div className="h-1 w-12 rounded-full bg-cyan-300" aria-hidden="true" />
      <h1 className="mt-6 text-5xl font-semibold tracking-tight sm:text-7xl">TraceOps AI</h1>
      <p className="mt-4 max-w-xl text-lg text-slate-300">API monitoring and incident detection</p>
      <section
        aria-labelledby="liveness-heading"
        className="mt-12 max-w-lg rounded-2xl border border-slate-700 bg-slate-950/70 p-6 sm:p-8"
      >
        <h2 id="liveness-heading" className="text-lg font-medium">Control API liveness</h2>
        <p className={apiLive ? "mt-3 text-emerald-300" : "mt-3 text-amber-300"}>
          {apiLive ? "API reachable" : "API unavailable"}
        </p>
        <p className="mt-3 text-sm text-slate-400">Checked when this page loads.</p>
      </section>
    </main>
  );
}
