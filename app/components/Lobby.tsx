"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ARENA_ADDRESS, EXPLORER, fetchLobby, formatQor, PROOF_TXS, short, statusLabel, type MatchView } from "../../lib/arena";
import { ActionPanel } from "./ActionPanel";
import { Shell } from "./Shell";

export function Lobby() {
  const [matches, setMatches] = useState<MatchView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true); setError(null);
    try { setMatches(await fetchLobby()); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setMatches(null); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  const count = matches?.length ?? 0;
  const waiting = matches?.filter((m) => m.status === 0).length ?? 0;
  const active = matches?.filter((m) => m.status === 1).length ?? 0;

  return (
    <Shell active="lobby">
      <section className="pb-16 md:pb-24">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">Two-player game</p>
        <h1 className="mt-6 max-w-4xl text-[clamp(3rem,7.5vw,7rem)] font-medium leading-[0.92] tracking-[-0.055em]">
          Pick a secret square.
          <br />
          Take your shot.
          <br />
          Win the pot.
        </h1>
        <p className="mt-8 max-w-xl text-base leading-7 text-[var(--muted)]">
          Each player hides one secret square on a 16-square board and puts in the same stake. Take turns firing. When you guess right, you win.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/replay" className="mono inline-flex rounded-full bg-[var(--ink)] px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02]">Replay a settled duel</Link>
          <Link href="/result?id=9" className="mono inline-flex rounded-full bg-[var(--soft)] px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[var(--ink)] transition-transform duration-200 hover:scale-[1.02]">See the result</Link>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-3 max-w-3xl">
          <Step n="1" title="Create or join" text="Start a match with a stake, or join one waiting for an opponent." />
          <Step n="2" title="Fire shots" text="Pick a square from 0 to 15. Your opponent confirms hit or miss." />
          <Step n="3" title="Win the pot" text="First correct hit ends the match and pays the winner." />
        </div>
        <div className="mt-10 flex flex-wrap gap-8 text-sm text-[var(--muted)]">
          <span><span className="text-[var(--ink)]">{loading ? "—" : count}</span> matches</span>
          <span><span className="text-[var(--ink)]">{loading ? "—" : waiting}</span> open to join</span>
          <span><span className="text-[var(--ink)]">{loading ? "—" : active}</span> in progress</span>
          <button onClick={load} className="mono text-[11px] uppercase tracking-[0.2em] transition-colors hover:text-[var(--ink)]">Refresh</button>
        </div>
      </section>

      <section className="pb-20">
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-medium tracking-[-0.03em]">Matches on chain</h2>
          <span className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Live from chain</span>
        </div>
        {loading && <LoadingBlock label="Loading matches from chain" />}
        {!loading && error && <Err title="Failed to load lobby" message={error} />}
        {!loading && !error && matches?.length === 0 && <Empty>No matches found on chain. Create the first duel below.</Empty>}
        {!loading && !error && matches && matches.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {matches.map((m, i) => {
              const open = m.joiner === "0x0000000000000000000000000000000000000000";
              return (
                <article key={m.id.toString()} className="reveal group rounded-[24px] bg-[var(--soft)] p-6 transition-transform duration-300 hover:-translate-y-1" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="text-5xl font-medium leading-none tracking-[-0.05em]">{m.id.toString().padStart(2, "0")}</div>
                    <div className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">{statusLabel(m.status)}{m.pending ? " · reveal" : ""}</div>
                  </div>
                  <div className="mt-10 grid gap-4 text-sm">
                    <Row label="Stake" value={formatQor(m.stake)} />
                    <Row label="Creator" value={short(m.creator)} />
                    <Row label={open ? "Joiner" : m.status === 1 ? "Turn" : "Joiner"} value={open ? "Open seat" : m.status === 1 ? short(m.turn) : short(m.joiner)} />
                  </div>
                  <div className="mt-6 flex gap-3">
                    {m.status === 2 ? (
                      <Link href={`/result?id=${m.id.toString()}`} className="mono rounded-full bg-[var(--ink)] px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02]">Result</Link>
                    ) : (
                      <Link href={`/board?id=${m.id.toString()}`} className="mono rounded-full bg-[var(--ink)] px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02]">Play</Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="pb-20">
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-medium tracking-[-0.03em]">On-chain proof</h2>
          <span className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Match 09 · Diana 9800</span>
        </div>
        <div className="rounded-[24px] bg-[var(--soft)] p-6 md:p-8">
          <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Every move was ML-DSA-87 signed and settled on Diana. Verify each transaction on the explorer.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {PROOF_TXS.map((tx) => (
              <a key={tx.label} href={`${EXPLORER}/tx/${tx.hash}`} target="_blank" rel="noreferrer" title={tx.hash} className="flex items-baseline justify-between gap-4 rounded-[16px] bg-[var(--bg)] px-4 py-3 transition-transform duration-200 hover:scale-[1.02]">
                <span className="text-sm font-medium">{tx.label}</span>
                <span className="mono text-xs text-[var(--muted)]">{short(tx.hash)}</span>
              </a>
            ))}
          </div>
          <div className="mt-6 border-t border-[color-mix(in_srgb,var(--ink)_12%,transparent)] pt-6">
            <Row label="Contract" value={<a href={`${EXPLORER}/address/${ARENA_ADDRESS}`} target="_blank" rel="noreferrer" className="mono underline">{ARENA_ADDRESS}</a>} />
          </div>
        </div>
      </section>

      <ActionPanel match={matches?.find((m) => m.status === 0) ?? matches?.find((m) => m.status === 1) ?? null} onDone={load} />
    </Shell>
  );
}

function Step({ n, title, text }: { n: string; title: string; text: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-5"><div className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Step {n}</div><div className="mt-3 text-lg font-medium tracking-[-0.02em]">{title}</div><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{text}</p></div>;
}
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex items-baseline justify-between gap-4"><span className="text-[var(--muted)]">{label}</span><span className="mono text-xs text-right break-all">{value}</span></div>;
}
function LoadingBlock({ label }: { label: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-8"><div className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">{label}</div><div className="mt-6 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"><div className="h-full w-1/3 rounded-full bg-[var(--ink)] [animation:load_1.4s_ease-in-out_infinite]" /></div><style>{`@keyframes load{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}`}</style></div>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-8 text-sm leading-6 text-[var(--muted)]">{children}</div>;
}
function Err({ title, message }: { title: string; message: string }) {
  return <div className="rounded-[24px] bg-[#8b2e2e] p-8 text-sm text-[var(--bg)]"><p className="font-medium">{title}</p><p className="mt-3 mono text-xs break-all opacity-80">{message}</p></div>;
}
