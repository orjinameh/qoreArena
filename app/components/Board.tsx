"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MAX_CELLS, fetchFiredCells, fetchMatch, formatQor, short, statusLabel, type MatchView, ZERO } from "../../lib/arena";
import { ActionPanel } from "./ActionPanel";
import { Shell } from "./Shell";

export function Board() {
  const params = useSearchParams();
  const initialId = params.get("id") ?? "0";
  const [matchIdInput, setMatchIdInput] = useState(initialId);
  const [match, setMatch] = useState<MatchView | null>(null);
  const [firedByCreator, setFiredByCreator] = useState<boolean[] | null>(null);
  const [firedByJoiner, setFiredByJoiner] = useState<boolean[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  async function load(idStr = matchIdInput) {
    setLoading(true); setError(null);
    try {
      const id = BigInt(idStr.trim());
      const m = await fetchMatch(id);
      setMatch(m); setLoadedId(id.toString());
      if (m && m.joiner.toLowerCase() !== ZERO) {
        const [c, j] = await Promise.all([fetchFiredCells(id, m.creator), fetchFiredCells(id, m.joiner)]);
        setFiredByCreator(c); setFiredByJoiner(j);
      } else { setFiredByCreator(null); setFiredByJoiner(null); }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setMatch(null); setFiredByCreator(null); setFiredByJoiner(null);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(initialId); }, [initialId]);
  const active = match ? (match.turn.toLowerCase() === match.creator.toLowerCase() ? "Creator" : "Joiner") : "";

  return (
    <Shell active="board">
      <section className="pb-12 md:pb-16">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">Match board</p>
        <div className="mt-6 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-[clamp(3rem,7vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">Take the shot.</h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-[var(--muted)]">Load a match to see the 16-square board. Fire at a square when it’s your turn. If your opponent fires at you, reveal whether they hit your secret square.</p>
          </div>
          <div className="flex items-end gap-4 rounded-[24px] bg-[var(--soft)] p-5">
            <label className="block"><span className="mono mb-2 block text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Match number</span>
              <input value={matchIdInput} onChange={(e) => setMatchIdInput(e.target.value)} className="mono w-24 bg-transparent text-3xl outline-none" />
            </label>
            <button onClick={() => load()} className="mono rounded-full bg-[var(--ink)] px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02]">Load</button>
          </div>
        </div>
      </section>

      {loading && <LoadingBlock label="Loading match from chain" />}
      {!loading && error && <Err title="Failed to load board" message={error} />}
      {!loading && !error && loadedId !== null && !match && <Empty>No match found for ID {loadedId}. Pick an existing on-chain match.</Empty>}
      {!loading && !error && match && (
        <section className="space-y-8">
          <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
            <div className="rounded-[24px] bg-[var(--ink)] p-8 text-[var(--bg)]">
              <div className="mono text-[11px] uppercase tracking-[0.24em] opacity-60">Match</div>
              <div className="mt-3 text-[5rem] font-medium leading-none tracking-[-0.06em]">{match.id.toString().padStart(2, "0")}</div>
              <div className="mt-6 text-sm opacity-70">{statusLabel(match.status)}{match.pending ? " · waiting for reveal" : ""}</div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Info label="Stake" value={formatQor(match.stake)} />
              <Info label="Turn" value={match.status === 1 ? active : "—"} />
              <Info label="Player" value={match.status === 1 ? short(match.turn) : "—"} />
              <Info label="Waiting on" value={match.pending ? `Reveal for shot ${match.cell.toString()}` : "Next shot"} />
            </div>
          </div>

          {match.joiner.toLowerCase() === ZERO ? (
            <Empty>Match is waiting for a joiner. Fire data appears after join.</Empty>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <Grid title="Creator fires" actor={short(match.creator)} fired={firedByCreator} pending={match.pending} pendingCell={Number(match.cell)} active={match.firingPlayer.toLowerCase() === match.creator.toLowerCase()} />
              <Grid title="Joiner fires" actor={short(match.joiner)} fired={firedByJoiner} pending={match.pending} pendingCell={Number(match.cell)} active={match.firingPlayer.toLowerCase() === match.joiner.toLowerCase()} />
            </div>
          )}
          {match.status === 1 && match.pending && <div className="rounded-[24px] bg-[var(--soft)] p-6 text-sm text-[var(--muted)]">Pending reveal on cell <span className="mono text-[var(--ink)]">{match.cell.toString()}</span> by defender <span className="mono text-[var(--ink)]">{short(match.turn)}</span>.</div>}
          <ActionPanel match={match} onDone={() => load(match.id.toString())} />
        </section>
      )}
    </Shell>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-[24px] bg-[var(--soft)] p-6"><div className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{label}</div><div className="mt-3 text-2xl font-medium tracking-[-0.03em] break-all">{value}</div></div>;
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
function Grid({ title, actor, fired, pending, pendingCell, active }: { title: string; actor: string; fired: boolean[] | null; pending: boolean; pendingCell: number; active: boolean }) {
  return (
    <div className="rounded-[24px] bg-[var(--soft)] p-6">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div><h2 className="text-2xl font-medium tracking-[-0.03em]">{title}</h2><div className="mt-1 mono text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">{actor}</div></div>
        <span className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{active ? "firing" : "waiting"}</span>
      </div>
      {!fired ? <div className="text-sm text-[var(--muted)]">No fire data.</div> : (
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: MAX_CELLS }, (_, c) => {
            const isFired = fired[c];
            const isPending = pending && pendingCell === c && active;
            return (
              <div key={c} className={`aspect-square rounded-[16px] p-3 transition-all duration-300 ${isPending ? "bg-[var(--ink)] text-[var(--bg)] scale-[1.02]" : isFired ? "bg-[color-mix(in_srgb,var(--ink)_12%,var(--bg))] text-[var(--ink)]" : "bg-[var(--bg)] text-[var(--muted)]"}`}>
                <div className="flex h-full flex-col justify-between">
                  <span className="mono text-[11px] tracking-[0.08em]">{String(c).padStart(2, "0")}</span>
                  <span className="mono text-[10px] uppercase tracking-[0.14em]">{isFired ? "Fired" : ""}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
