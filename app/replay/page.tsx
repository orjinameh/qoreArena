"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { EXPLORER, fetchMatch, formatQor, PROOF_TXS, publicClient, statusLabel, short, type MatchView } from "../../lib/arena";
import { Shell } from "../components/Shell";

type Step = { status: string; block: bigint; gas: bigint };

export default function ReplayPage() {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [match, setMatch] = useState<MatchView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(null);
      try {
        const [receipts, m] = await Promise.all([
          Promise.all(PROOF_TXS.map((t) => publicClient.getTransactionReceipt({ hash: t.hash }))),
          fetchMatch(9n),
        ]);
        if (!alive) return;
        setSteps(receipts.map((r) => ({ status: r.status, block: r.blockNumber, gas: r.gasUsed })));
        setMatch(m);
      } catch (e) {
        if (alive) { setError(e instanceof Error ? e.message : String(e)); setSteps(null); }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const tx = PROOF_TXS[active];
  const step = steps?.[active];

  return (
    <Shell active="replay">
      <section className="pb-16 md:pb-24">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">No keys needed</p>
        <h1 className="mt-6 max-w-4xl text-[clamp(3rem,7vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">
          Replay the settled duel.
        </h1>
        <p className="mt-8 max-w-xl text-base leading-7 text-[var(--muted)]">
          Match 9 was created, joined, fired on and settled on Diana. Every step below is a real transaction — read live from chain, not a mock.
        </p>
      </section>

      {loading && <Block label="Loading transactions from chain" />}
      {!loading && error && <div className="rounded-[24px] bg-[#8b2e2e] p-8 text-sm text-[var(--bg)]"><p className="font-medium">Could not load replay</p><p className="mono mt-3 text-xs break-all opacity-80">{error}</p></div>}

      {!loading && !error && steps && (
        <section className="pb-20">
          <div className="flex flex-wrap gap-2">
            {PROOF_TXS.map((t, i) => (
              <button key={t.label} onClick={() => setActive(i)} className={`mono rounded-full px-5 py-3 text-[11px] uppercase tracking-[0.18em] transition-transform duration-200 hover:scale-[1.02] ${i === active ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--soft)] text-[var(--muted)]"}`}>
                {String(i + 1).padStart(2, "0")} {t.label}
              </button>
            ))}
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="rounded-[24px] bg-[var(--soft)] p-6 md:p-8">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-3xl font-medium tracking-[-0.04em]">{tx.label}</h2>
                <span className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">{step?.status}</span>
              </div>
              <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-3">
                <Datum label="Block" value={step ? step.block.toString() : "—"} />
                <Datum label="Gas used" value={step ? step.gas.toString() : "—"} />
                <Datum label="Match" value="09" />
              </dl>
              <div className="mt-8 border-t border-[color-mix(in_srgb,var(--ink)_12%,transparent)] pt-6">
                <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Transaction</p>
                <a href={`${EXPLORER}/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="mono mt-3 block text-xs break-all underline">{tx.hash}</a>
              </div>
            </div>
            <div className="rounded-[24px] bg-[var(--ink)] p-6 text-[var(--bg)] md:p-8">
              <p className="mono text-[11px] uppercase tracking-[0.28em] opacity-60">Final state</p>
              <div className="mt-6 space-y-5 text-sm">
                <Row label="Status" value={match ? statusLabel(match.status) : "—"} />
                <Row label="Fired cell" value={match ? match.cell.toString() : "—"} />
                <Row label="Stake" value={match ? formatQor(match.stake) : "—"} />
                <Row label="Creator" value={match ? short(match.creator) : "—"} />
                <Row label="Joiner" value={match ? short(match.joiner) : "—"} />
              </div>
              <Link href="/result?id=9" className="mono mt-8 inline-flex rounded-full bg-[var(--bg)] px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[var(--ink)]">Open result</Link>
            </div>
          </div>
        </section>
      )}
    </Shell>
  );
}

function Datum({ label, value }: { label: string; value: string }) {
  return <div><dt className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{label}</dt><dd className="mono mt-2 text-lg">{value}</dd></div>;
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex items-baseline justify-between gap-4"><span className="opacity-70">{label}</span><span className="mono text-xs text-right">{value}</span></div>;
}
function Block({ label }: { label: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-8"><p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">{label}</p><div className="mt-6 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"><div className="h-full w-1/3 rounded-full bg-[var(--ink)] [animation:load_1.4s_ease-in-out_infinite]" /></div><style>{`@keyframes load{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}`}</style></div>;
}
