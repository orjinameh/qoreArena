"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { EXPLORER, fetchSignedTrace, short, type SignedStep } from "../../lib/arena";
import { Shell } from "../components/Shell";

export default function GuidedPage() {
  const [steps, setSteps] = useState<SignedStep[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(null);
      try {
        const trace = await fetchSignedTrace();
        if (alive) { setSteps(trace); setDraft(expected(trace[0])); }
      } catch (e) {
        if (alive) { setError(e instanceof Error ? e.message : String(e)); setSteps(null); }
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);

  const step = steps?.[index];
  const value = step ? expected(step) : "";

  function next() {
    if (!steps) return;
    const i = index + 1;
    if (i >= steps.length) return;
    setIndex(i); setDraft(expected(steps[i])); setSubmitted(false);
  }

  return (
    <Shell active="guided">
      <section className="pb-12 md:pb-16">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">Guided demo · match 09</p>
        <h1 className="mt-6 max-w-4xl text-[clamp(3rem,7vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">
          Play the recorded duel.
        </h1>
        <p className="mt-8 max-w-xl text-base leading-7 text-[var(--muted)]">
          Match 9, one move at a time. The values are locked to what actually happened — you can type, but only the recorded move is accepted.
        </p>
      </section>

      {loading && <Block label="Loading recorded actions from chain" />}
      {!loading && error && <div className="rounded-[24px] bg-[#8b2e2e] p-8 text-sm text-[var(--bg)]"><p className="font-medium">Could not load the recorded duel</p><p className="mono mt-3 text-xs break-all opacity-80">{error}</p></div>}

      {!loading && !error && steps && step && (
        <section className="rounded-[32px] bg-[var(--ink)] p-6 text-[var(--bg)] md:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="mono text-[11px] uppercase tracking-[0.28em] opacity-60">Your move · {step.label}</p>
            <div className="flex gap-2" aria-label={`Step ${index + 1} of ${steps.length}`}>
              {steps.map((_, i) => <span key={i} className={`h-1 w-8 rounded-full ${i <= index ? "bg-[var(--bg)]" : "bg-[color-mix(in_srgb,var(--bg)_20%,transparent)]"}`} />)}
            </div>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-[280px_1fr]">
            <div>
              <h2 className="text-4xl font-medium leading-none tracking-[-0.04em]">{step.fn}()</h2>
              <p className="mt-4 max-w-xs text-sm leading-6 opacity-70">A recorded action from the finished match. The keyed player&apos;s signature is already on chain.</p>
              <div className="mono mt-6 space-y-2 text-xs opacity-60">
                <p>KEYED {short(step.player)}</p>
                <p>SUBMITTED {short(step.from)}</p>
              </div>
            </div>

            <div className="space-y-5 rounded-[24px] bg-[color-mix(in_srgb,var(--bg)_8%,transparent)] p-6">
              <label className="block space-y-2">
                <span className="mono block text-[11px] uppercase tracking-[0.16em] opacity-60">Recorded value</span>
                <input
                  value={draft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraft(v === value || value.startsWith(v) ? v : value);
                    setSubmitted(false);
                  }}
                  className="mono w-full border-b border-[color-mix(in_srgb,var(--bg)_24%,transparent)] bg-transparent px-0 py-2 text-lg outline-none focus:border-[var(--bg)]"
                  aria-label="Recorded move"
                />
              </label>
              <p className="mono text-[11px] uppercase tracking-[0.16em] opacity-60">Secret spot stays hidden in the Merkle root</p>

              {!submitted ? (
                <button onClick={() => setSubmitted(true)} disabled={draft !== value} className="mono inline-flex rounded-full bg-[var(--bg)] px-5 py-3 text-[11px] uppercase tracking-[0.18em] text-[var(--ink)] transition-transform duration-200 hover:scale-[1.02] disabled:opacity-30">Sign &amp; submit</button>
              ) : (
                <div className="rounded-[16px] bg-[color-mix(in_srgb,var(--bg)_10%,transparent)] p-4">
                  <p className="mono text-[11px] uppercase tracking-[0.18em] opacity-60">{step.status} · block {step.block.toString()} · {step.gas.toString()} gas</p>
                  <a href={`${EXPLORER}/tx/${step.hash}`} target="_blank" rel="noreferrer" className="mono mt-3 block break-all text-xs underline">{step.hash}</a>
                  <p className="mono mt-3 text-[11px] uppercase tracking-[0.16em] opacity-60">Signature {(step.sig.length - 2) / 2} bytes · ML-DSA-87</p>
                  {index < steps.length - 1 ? (
                    <button onClick={next} className="mono mt-6 inline-flex rounded-full bg-[var(--bg)] px-5 py-3 text-[11px] uppercase tracking-[0.18em] text-[var(--ink)] transition-transform duration-200 hover:scale-[1.02]">Next action</button>
                  ) : (
                    <Link href="/result?id=9" className="mono mt-6 inline-flex rounded-full bg-[var(--bg)] px-5 py-3 text-[11px] uppercase tracking-[0.18em] text-[var(--ink)] transition-transform duration-200 hover:scale-[1.02]">See the result</Link>
                  )}
                </div>
              )}
            </div>
          </div>
          <p className="mono mt-8 text-[11px] uppercase tracking-[0.18em] opacity-60">Replay mode — no new transaction is sent</p>
        </section>
      )}
    </Shell>
  );
}

/** The single input is the action's decisive recorded value. */
function expected(step: SignedStep): string {
  if (step.fn === "create") return step.params.find((p) => p.label === "Stake")?.value ?? "";
  if (step.fn === "join") return step.params.find((p) => p.label === "Root")?.value ?? "";
  if (step.fn === "fire") return step.params.find((p) => p.label === "Cell")?.value ?? "";
  return step.params.find((p) => p.label === "Hit")?.value ?? "";
}
function Block({ label }: { label: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-8"><p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">{label}</p><div className="mt-6 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"><div className="h-full w-1/3 rounded-full bg-[var(--ink)] [animation:load_1.4s_ease-in-out_infinite]" /></div><style>{`@keyframes load{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}`}</style></div>;
}
