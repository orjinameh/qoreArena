"use client";
import { useEffect, useState } from "react";
import { ZERO, fetchMatchResult, formatQorWei, statusLabel } from "../../lib/arena";
import { Shell } from "./Shell";

type FinishedView = { winner: string; amount: bigint; txHash: string };
type ResultState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty"; matchId: string }
  | { kind: "ready"; matchId: string; match: NonNullable<Awaited<ReturnType<typeof fetchMatchResult>>["match"]>; finished: FinishedView | null; winnerCredit: bigint | null };

export function MatchResult() {
  const [matchIdInput, setMatchIdInput] = useState("0");
  const [state, setState] = useState<ResultState>({ kind: "loading" });

  async function load(idStr = matchIdInput) {
    setState({ kind: "loading" });
    try {
      const id = BigInt(idStr.trim());
      const { match, finished, winnerCredit } = await fetchMatchResult(id);
      if (!match) setState({ kind: "empty", matchId: id.toString() });
      else setState({ kind: "ready", matchId: id.toString(), match, finished: finished ? { winner: finished.winner, amount: finished.amount, txHash: finished.txHash ?? "unknown" } : null, winnerCredit: winnerCredit ?? null });
    } catch (e) { setState({ kind: "error", message: e instanceof Error ? e.message : String(e) }); }
  }

  useEffect(() => { load("0"); }, []);

  return (
    <Shell title="Result" active="result">
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="text-sm"><span className="mb-2 block text-[#5a646e]">Match ID</span>
          <input value={matchIdInput} onChange={(e) => setMatchIdInput(e.target.value)} className="mono w-40 border border-[#1f252b] bg-transparent px-3 py-2 outline-none focus:bg-[#ece8e1]" />
        </label>
        <button onClick={() => load()} className="border border-[#1f252b] px-4 py-2 text-sm hover:bg-[#1f252b] hover:text-[#f5f3ef]">Load</button>
      </div>

      {state.kind === "loading" && <Box>Loading result from chain…</Box>}
      {state.kind === "error" && <Err title="Failed to load result" message={state.message} />}
      {state.kind === "empty" && <Box dashed>No match found for ID {state.matchId}. Select an existing on-chain match.</Box>}
      {state.kind === "ready" && (
        <section className="space-y-6">
          <div className="grid gap-px border border-[#1f252b] bg-[#1f252b] sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Match" value={state.matchId} />
            <Stat label="Status" value={statusLabel(state.match.status)} />
            <Stat label="Stake (wei)" value={state.match.stake.toString()} />
            <Stat label="Last action" value={state.match.lastAction.toString()} />
            <Stat label="Creator" value={state.match.creator} />
            <Stat label="Joiner" value={state.match.joiner === ZERO ? "—" : state.match.joiner} />
          </div>
          <div className="border border-[#1f252b] p-6">
            <p className="text-xs uppercase tracking-[0.16em] text-[#5a646e]">Outcome</p>
            {state.match.status !== 2 && <p className="mt-3 text-sm text-[#5a646e]">Match is not finished on-chain (status {statusLabel(state.match.status)}). No Finished event shown.</p>}
            {state.match.status === 2 && !state.finished && <p className="mt-3 text-sm text-[#5a646e]">Status is Finished, but no Finished event was found from the deployment block range. On-chain state shows status=Finished.</p>}
            {state.match.status === 2 && state.finished && (
              <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
                <Field label="Winner" value={state.finished.winner} />
                <Field label="Amount (event)" value={formatQorWei(state.finished.amount)} />
                <Field label="Finished tx" value={state.finished.txHash} />
                <Field label="Winner credits" value={state.winnerCredit !== null ? formatQorWei(state.winnerCredit) : "—"} />
              </div>
            )}
          </div>
        </section>
      )}
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="bg-[#f5f3ef] p-4"><div className="text-xs uppercase tracking-[0.16em] text-[#5a646e]">{label}</div><div className="mt-2 mono text-sm break-all">{value}</div></div>;
}
function Field({ label, value }: { label: string; value: string }) {
  return <div><div className="text-[#5a646e]">{label}</div><div className="mt-1 mono break-all">{value}</div></div>;
}
function Box({ children, dashed }: { children: React.ReactNode; dashed?: boolean }) {
  return <div className={`p-8 text-sm text-[#5a646e] ${dashed ? "border border-dashed border-[#1f252b]" : "border border-[#1f252b]"}`}>{children}</div>;
}
function Err({ title, message }: { title: string; message: string }) {
  return <div className="border border-[#8b2e2e] bg-[#fff8f8] p-8 text-sm text-[#8b2e2e]"><p className="font-medium">{title}</p><p className="mt-2 mono text-xs break-all">{message}</p></div>;
}
