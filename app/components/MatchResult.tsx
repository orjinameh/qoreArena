"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ZERO, fetchMatchResult, formatQor, short, statusLabel } from "../../lib/arena";
import { Shell } from "./Shell";

type FinishedView = { winner: string; amount: bigint; txHash: string };
type ResultState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty"; matchId: string }
  | { kind: "ready"; matchId: string; match: NonNullable<Awaited<ReturnType<typeof fetchMatchResult>>["match"]>; finished: FinishedView | null; winnerCredit: bigint | null };

export function MatchResult() {
  const params = useSearchParams();
  const initialId = params.get("id") ?? "0";
  const [matchIdInput, setMatchIdInput] = useState(initialId);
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

  useEffect(() => { load(initialId); }, [initialId]);

  return (
    <Shell active="result">
      <section className="pb-12 md:pb-16">
        <p className="mono text-[11px] uppercase tracking-[0.28em] text-[var(--muted)]">Match result</p>
        <div className="mt-6 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-[clamp(3rem,7vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">Who won?</h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-[var(--muted)]">Load a match ID to see its on-chain status, winner, payout event, and credited balance.</p>
          </div>
          <div className="flex items-end gap-4 rounded-[24px] bg-[var(--soft)] p-5">
            <label className="block"><span className="mono mb-2 block text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Match number</span>
              <input value={matchIdInput} onChange={(e) => setMatchIdInput(e.target.value)} className="mono w-24 bg-transparent text-3xl outline-none" />
            </label>
            <button onClick={() => load()} className="mono rounded-full bg-[var(--ink)] px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02]">Load</button>
          </div>
        </div>
      </section>

      {state.kind === "loading" && <LoadingBlock label="Loading result from chain" />}
      {state.kind === "error" && <Err title="Failed to load result" message={state.message} />}
      {state.kind === "empty" && <Empty>No match found for ID {state.matchId}. Pick an existing on-chain match.</Empty>}
      {state.kind === "ready" && (
        <section className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="rounded-[24px] bg-[var(--ink)] p-8 text-[var(--bg)] md:p-10">
              <div className="mono text-[11px] uppercase tracking-[0.24em] opacity-60">Match {state.matchId}</div>
              <div className="mt-4 text-[clamp(3rem,7vw,6rem)] font-medium leading-[0.9] tracking-[-0.06em]">
                {state.match.status === 2 ? "Settled" : statusLabel(state.match.status)}
              </div>
              <p className="mt-6 max-w-lg text-sm leading-6 opacity-70">
                {state.match.status === 2 ? "Final outcome read from on-chain match state and Finished event." : "This match has not settled yet. No final payout event to show."}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <Info label="Stake" value={formatQor(state.match.stake)} />
              <Info label="Status" value={statusLabel(state.match.status)} />
            </div>
          </div>

          <div className="rounded-[24px] bg-[var(--soft)] p-6 md:p-8">
            <p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted)]">Outcome</p>
            {state.match.status !== 2 && <p className="mt-6 text-sm text-[var(--muted)]">Match is not finished on-chain (status {statusLabel(state.match.status)}). No Finished event shown.</p>}
            {state.match.status === 2 && !state.finished && <p className="mt-6 text-sm text-[var(--muted)]">Status is Finished, but no Finished event was found in the scanned block range. On-chain state shows status=Finished.</p>}
            {state.match.status === 2 && state.finished && (
              <div className="mt-8 grid gap-8 md:grid-cols-2">
                <div className="md:col-span-2">
                  <div className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">Winner</div>
                  <div className="mt-3 mono break-all text-2xl tracking-[-0.03em] md:text-4xl">{state.finished.winner}</div>
                </div>
                <Info plain label="Payout" value={formatQor(state.finished.amount)} />
                <Info plain label="Winner balance" value={state.winnerCredit !== null ? formatQor(state.winnerCredit) : "—"} />
                <div className="md:col-span-2"><Info plain label="Settlement record" value={state.finished.txHash} /></div>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Info label="Creator" value={short(state.match.creator)} />
            <Info label="Joiner" value={state.match.joiner === ZERO ? "—" : short(state.match.joiner)} />
          </div>
        </section>
      )}
    </Shell>
  );
}

function Info({ label, value, plain }: { label: string; value: string; plain?: boolean }) {
  return <div className={plain ? "" : "rounded-[24px] bg-[var(--soft)] p-6"}><div className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{label}</div><div className="mt-3 text-xl font-medium tracking-[-0.03em] break-all">{value}</div></div>;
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
