"use client";
import { useEffect, useState } from "react";
import { MAX_CELLS, fetchFiredCells, fetchMatch, short, statusLabel, type MatchView, ZERO } from "../../lib/arena";
import { ActionPanel } from "./ActionPanel";
import { Shell } from "./Shell";

export function Board() {
  const [matchIdInput, setMatchIdInput] = useState("0");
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

  useEffect(() => { load("0"); }, []);
  const active = match ? (match.turn.toLowerCase() === match.creator.toLowerCase() ? "Creator" : "Joiner") : "";

  return (
    <Shell title="Board" active="board">
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="text-sm"><span className="mb-2 block text-[#5a646e]">Match ID</span>
          <input value={matchIdInput} onChange={(e) => setMatchIdInput(e.target.value)} className="mono w-40 border border-[#1f252b] bg-transparent px-3 py-2 outline-none focus:bg-[#ece8e1]" />
        </label>
        <button onClick={() => load()} className="border border-[#1f252b] px-4 py-2 text-sm hover:bg-[#1f252b] hover:text-[#f5f3ef]">Load</button>
      </div>

      {loading && <Box>Loading match from chain…</Box>}
      {!loading && error && <Err title="Failed to load board" message={error} />}
      {!loading && !error && loadedId !== null && !match && <Box dashed>No match found for ID {loadedId}. Select an existing on-chain match.</Box>}
      {!loading && !error && match && (
        <section className="space-y-6">
          <div className="grid gap-px border border-[#1f252b] bg-[#1f252b] sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Match" value={match.id.toString()} />
            <Stat label="Status" value={`${statusLabel(match.status)}${match.pending ? " · pending reveal" : ""}`} />
            <Stat label="Stake (wei)" value={match.stake.toString()} />
            <Stat label="Turn" value={match.status === 1 ? `${active} ${short(match.turn)}` : "—"} />
          </div>
          {match.joiner.toLowerCase() === ZERO ? (
            <Box dashed>Match is waiting for a joiner. Board fire data appears after join.</Box>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Grid title={`Creator fires (${short(match.creator)})`} fired={firedByCreator} pending={match.pending} pendingCell={Number(match.cell)} active={match.firingPlayer.toLowerCase() === match.creator.toLowerCase()} />
              <Grid title={`Joiner fires (${short(match.joiner)})`} fired={firedByJoiner} pending={match.pending} pendingCell={Number(match.cell)} active={match.firingPlayer.toLowerCase() === match.joiner.toLowerCase()} />
            </div>
          )}
          {match.status === 1 && match.pending && <Box>Pending reveal on cell <span className="mono">{match.cell.toString()}</span> by defender <span className="mono">{short(match.turn)}</span>.</Box>}
          <ActionPanel match={match} onDone={() => load(match.id.toString())} />
        </section>
      )}
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="bg-[#f5f3ef] p-4"><div className="text-xs uppercase tracking-[0.16em] text-[#5a646e]">{label}</div><div className="mt-2 mono text-sm break-all">{value}</div></div>;
}
function Box({ children, dashed }: { children: React.ReactNode; dashed?: boolean }) {
  return <div className={`p-8 text-sm text-[#5a646e] ${dashed ? "border border-dashed border-[#1f252b]" : "border border-[#1f252b]"}`}>{children}</div>;
}
function Err({ title, message }: { title: string; message: string }) {
  return <div className="border border-[#8b2e2e] bg-[#fff8f8] p-8 text-sm text-[#8b2e2e]"><p className="font-medium">{title}</p><p className="mt-2 mono text-xs break-all">{message}</p></div>;
}
function Grid({ title, fired, pending, pendingCell, active }: { title: string; fired: boolean[] | null; pending: boolean; pendingCell: number; active: boolean }) {
  return (
    <div className="border border-[#1f252b] p-4">
      <div className="mb-4 flex items-center justify-between text-sm"><h2 className="font-medium">{title}</h2><span className="mono text-xs text-[#5a646e]">{active ? "firing" : "waiting"}</span></div>
      {!fired ? <div className="text-sm text-[#5a646e]">No fire data.</div> : (
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: MAX_CELLS }, (_, c) => {
            const isFired = fired[c];
            const isPending = pending && pendingCell === c && active;
            return <div key={c} className={`border px-2 py-4 text-center mono text-xs ${isPending ? "border-[#1f252b] bg-[#1f252b] text-[#f5f3ef]" : isFired ? "border-[#1f252b] bg-[#ece8e1]" : "border-[#1f252b]"}`}>{c}{isFired ? "·F" : ""}</div>;
          })}
        </div>
      )}
    </div>
  );
}
