"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { EXPLORER, fetchSignedTrace, short, type SignedStep } from "../../lib/arena";
import { Shell } from "../components/Shell";

export default function SignedFlowPage() {
  const [steps, setSteps] = useState<SignedStep[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(null);
      try {
        const trace = await fetchSignedTrace();
        if (alive) setSteps(trace);
      } catch (e) {
        if (alive) { setError(e instanceof Error ? e.message : String(e)); setSteps(null); }
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);

  const step = steps?.[active];

  return (
    <Shell active="signed-flow">
      <section className="pb-16 md:pb-24">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">Decoded from chain</p>
        <h1 className="mt-6 max-w-4xl text-[clamp(3rem,7vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">
          The signed actions.
        </h1>
        <p className="mt-8 max-w-2xl text-base leading-7 text-[var(--muted)]">
          These are the four real match-9 transactions, decoded from their calldata. Each carries an ML-DSA-87 signature over the player&apos;s action; the relayer submitted them and the Arena contract verified the key and signature before settling.
        </p>
      </section>

      {loading && <Block label="Decoding signed calldata from chain" />}
      {!loading && error && <div className="rounded-[24px] bg-[#8b2e2e] p-8 text-sm text-[var(--bg)]"><p className="font-medium">Could not load signed trace</p><p className="mono mt-3 text-xs break-all opacity-80">{error}</p></div>}

      {!loading && !error && steps && (
        <section className="pb-20">
          <div className="flex flex-wrap gap-2">
            {steps.map((s, i) => (
              <button key={s.label} onClick={() => setActive(i)} className={`mono rounded-full px-5 py-3 text-[11px] uppercase tracking-[0.18em] transition-transform duration-200 hover:scale-[1.02] ${i === active ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--soft)] text-[var(--muted)]"}`}>
                {String(i + 1).padStart(2, "0")} {s.label}
              </button>
            ))}
          </div>

          {step && (
            <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_320px]">
              <div className="rounded-[24px] bg-[var(--soft)] p-6 md:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-3xl font-medium tracking-[-0.04em]">{step.fn}()</h2>
                  <span className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">{step.status}</span>
                </div>
                <div className="mt-8 grid gap-4 sm:grid-cols-2">
                  <Datum label="Keyed player" value={short(step.player)} />
                  <Datum label="Submitted by" value={short(step.from)} />
                  <Datum label="Block" value={step.block.toString()} />
                  <Datum label="Gas used" value={step.gas.toString()} />
                </div>
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {step.params.map((p) => <div key={p.label} className="rounded-[16px] bg-[var(--bg)] px-4 py-3"><p className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">{p.label}</p><p className="mono mt-2 text-sm break-all">{p.value}</p></div>)}
                  <div className="rounded-[16px] bg-[var(--bg)] px-4 py-3"><p className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">ML-DSA-87 signature</p><p className="mono mt-2 text-sm">{(step.sig.length - 2) / 2} bytes</p></div>
                </div>
                <details className="mt-6">
                  <summary className="mono cursor-pointer text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">Show raw signature</summary>
                  <p className="mono mt-3 break-all text-xs">{step.sig}</p>
                </details>
                <div className="mt-6 border-t border-[color-mix(in_srgb,var(--ink)_12%,transparent)] pt-6">
                  <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Transaction</p>
                  <a href={`${EXPLORER}/tx/${step.hash}`} target="_blank" rel="noreferrer" className="mono mt-3 block text-xs break-all underline">{step.hash}</a>
                </div>
              </div>
              <div className="rounded-[24px] bg-[var(--ink)] p-6 text-[var(--bg)] md:p-8">
                <p className="mono text-[11px] uppercase tracking-[0.28em] opacity-60">How it was verified</p>
                <ol className="mt-6 space-y-4 text-sm">
                  <li><span className="mono text-xs opacity-60">01</span><p className="mt-1">Player signs <span className="mono text-xs">qorechain-msg-v1|qorechain-diana|arena|</span> plus ABI-encoded action data with ML-DSA-87.</p></li>
                  <li><span className="mono text-xs opacity-60">02</span><p className="mt-1">Relayer submits the signed call; the contract reads <span className="mono text-xs">pqcKeyStatus</span> for the keyed player.</p></li>
                  <li><span className="mono text-xs opacity-60">03</span><p className="mt-1"><span className="mono text-xs">pqcVerify</span> checks the raw signature over the exact message, then the player nonce is burned.</p></li>
                </ol>
                <Link href="/result?id=9" className="mono mt-8 inline-flex rounded-full bg-[var(--bg)] px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[var(--ink)]">Open result</Link>
              </div>
            </div>
          )}
        </section>
      )}
    </Shell>
  );
}

function Datum({ label, value }: { label: string; value: string }) {
  return <div><p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{label}</p><p className="mono mt-2 text-lg">{value}</p></div>;
}
function Block({ label }: { label: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-8"><p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">{label}</p><div className="mt-6 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"><div className="h-full w-1/3 rounded-full bg-[var(--ink)] [animation:load_1.4s_ease-in-out_infinite]" /></div><style>{`@keyframes load{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}`}</style></div>;
}
