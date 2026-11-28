"use client";
import { useState } from "react";
import { unifiedAccountFromSeed, isValidRecoveryCode } from "@qorechain/sdk";
import { parseEther, type Hex } from "viem";
import { short, statusLabel, ZERO, type MatchView } from "../../lib/arena";
import { submitCreate, submitFire, submitJoin, submitReveal, type PlayerAccount } from "../../lib/arenaActions";

type Props = { match: MatchView | null; onDone: () => Promise<void> | void };

export function ActionPanel({ match, onDone }: Props) {
  const [pk, setPk] = useState("");
  const [recovery, setRecovery] = useState("");
  const [account, setAccount] = useState<PlayerAccount | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [stake, setStake] = useState("0.000001");
  const [target, setTarget] = useState("3");
  const [fireCell, setFireCell] = useState("7");
  const [revealHit, setRevealHit] = useState(true);

  function parseStake(value: string) {
  try { return parseEther(value.trim() as `${number}`); } catch { throw new Error("Stake must be a QOR amount, like 0.000001"); }
}

function loadAccount() {
    setErr(null); setMsg(null);
    try {
      if (!/^0x[0-9a-fA-F]{64}$/.test(pk.trim())) throw new Error("Game key must be a 0x key");
      if (!isValidRecoveryCode(recovery.trim())) throw new Error("Recovery code is invalid");
      const acc = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(pk.trim().slice(2), "hex")), { recoveryCode: recovery.trim() });
      setAccount({ evm: acc.evm as Hex, pqcSecretKey: acc.pqc.secretKey });
      setMsg(`Loaded ${short(acc.evm)}. Keys stay in browser memory only.`);
    } catch (e) { setAccount(null); setErr(e instanceof Error ? e.message : String(e)); }
  }

  async function run(label: string, fn: () => Promise<{ tx: Hex; action: string; matchId?: bigint }>) {
    setBusy(label); setErr(null); setMsg(null);
    try {
      const out = await fn();
      setMsg(`${out.action} submitted: ${out.tx}${out.matchId !== undefined ? ` (match ${out.matchId.toString()})` : ""}`);
      await onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }

  const can = !!account && !busy;
  const mine = !!account && !!match && account.evm.toLowerCase() === match.turn.toLowerCase();
  const joinable = !!match && match.status === 0 && match.joiner === ZERO;
  const firable = !!match && match.status === 1 && !match.pending && mine;
  const revealable = !!match && match.status === 1 && match.pending && mine;
  return (
    <section className="mt-20 rounded-[32px] bg-[var(--ink)] p-6 text-[var(--bg)] md:p-10">
      <div className="mb-12 grid gap-8 lg:grid-cols-[280px_1fr]">
        <div>
          <p className="mono text-[11px] uppercase tracking-[0.28em] opacity-60">Play</p>
          <h2 className="mt-3 text-4xl font-medium leading-none tracking-[-0.04em]">Make your move.</h2>
          <p className="mt-4 max-w-xs text-sm leading-6 opacity-70">Connect your game key, sign your move in this browser, and we submit it to the match. Your keys stay here.</p>
          <p className="mono mt-4 max-w-xs text-[11px] uppercase tracking-[0.16em] opacity-60">Developer/demo tool — not a player wallet. Requires a registered key and a funded relayer window.</p>
        </div>
        <div className="space-y-5 rounded-[24px] bg-[color-mix(in_srgb,var(--bg)_8%,transparent)] p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field dark label="Game key"><input type="password" value={pk} onChange={e=>setPk(e.target.value)} className={darkInputCls} placeholder="Paste your private game key" /></Field>
            <Field dark label="Recovery code"><input type="password" value={recovery} onChange={e=>setRecovery(e.target.value)} className={darkInputCls} placeholder="Paste your recovery code" /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Btn dark onClick={loadAccount}>Load account</Btn>
            {account && <span className="mono text-xs opacity-70">{short(account.evm)}</span>}
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ActionBlock dark title="Create" note="Start a new duel">
          <Field dark label="Stake (QOR)"><input value={stake} onChange={e=>setStake(e.target.value)} className={darkInputCls} /></Field>
          <Field dark label="Your secret spot (0-15)"><input value={target} onChange={e=>setTarget(e.target.value)} className={darkInputCls} /></Field>
          <Btn dark disabled={!can} onClick={() => run("create", () => submitCreate(account!, parseStake(stake), Number(target)))} busy={busy==="create"}>Create</Btn>
        </ActionBlock>
        <ActionBlock dark title="Join" note={joinable ? `Match ${match!.id.toString()} / Waiting` : "No open seat"}>
          <Field dark label="Your secret spot (0-15)"><input value={target} onChange={e=>setTarget(e.target.value)} className={darkInputCls} /></Field>
          <Btn dark disabled={!can || !joinable} onClick={() => run("join", () => submitJoin(account!, match!.id, Number(target)))} busy={busy==="join"}>Join</Btn>
        </ActionBlock>
        <ActionBlock dark title="Fire" note={match?.status === 1 && !match.pending ? `Match ${match.id.toString()} / ${statusLabel(match.status)}` : "No active shot available"}>
          <Field dark label="Shot (0-15)"><input value={fireCell} onChange={e=>setFireCell(e.target.value)} className={darkInputCls} /></Field>
          <Btn dark disabled={!can || !firable} onClick={() => run("fire", () => submitFire(account!, match!.id, Number(fireCell)))} busy={busy==="fire"}>Fire</Btn>
        </ActionBlock>
        <ActionBlock dark title="Reveal" note={match?.status === 1 && match.pending ? `Respond to shot ${match.cell.toString()}` : "No pending reveal"}>
          <Field dark label="Your secret spot (0-15)"><input value={target} onChange={e=>setTarget(e.target.value)} className={darkInputCls} /></Field>
          <label className="flex items-center gap-2 mono text-[11px] uppercase tracking-[0.16em] opacity-70"><input type="checkbox" checked={revealHit} onChange={e=>setRevealHit(e.target.checked)} /> It was a hit</label>
          <Btn dark disabled={!can || !revealable} onClick={() => run("reveal", () => submitReveal(account!, match!.id, Number(match!.cell), revealHit, Number(target)))} busy={busy==="reveal"}>Reveal</Btn>
        </ActionBlock>
      </div>

      {busy && <div className="mt-6 flex items-center gap-3 mono text-[11px] uppercase tracking-[0.2em] opacity-70"><span className="inline-block h-3 w-3 animate-spin rounded-full border border-[var(--bg)] border-t-transparent" />Submitting {busy}</div>}
      {msg && <p className="mt-6 rounded-[16px] bg-[color-mix(in_srgb,var(--bg)_10%,transparent)] p-4 mono text-xs break-all">{msg} {msg.startsWith("tx:") && <a href={`https://diana-explorer.qorechain.com/tx/${msg.replace("tx: ","")}`} target="_blank" rel="noreferrer" className="underline opacity-80 hover:opacity-100">View</a>}</p>}
      {err && <p className="mt-6 rounded-[16px] bg-[#8b2e2e] p-4 mono text-xs break-all text-[var(--bg)]">{err}</p>}
    </section>
  );
}

const darkInputCls = "mono w-full border-b border-[color-mix(in_srgb,var(--bg)_24%,transparent)] bg-transparent px-0 py-2 text-sm text-[var(--bg)] outline-none transition-colors placeholder:text-[color-mix(in_srgb,var(--bg)_45%,transparent)] focus:border-[var(--bg)]";

function Field({ label, children, dark }: { label: string; children: React.ReactNode; dark?: boolean }) {
  return <label className="block space-y-2"><span className={`mono block text-[11px] uppercase tracking-[0.16em] ${dark ? "opacity-60" : "text-[var(--muted)]"}`}>{label}</span>{children}</label>;
}
function ActionBlock({ title, note, children, dark }: { title: string; note: string; children: React.ReactNode; dark?: boolean }) {
  return <div className={`space-y-4 rounded-[24px] p-5 ${dark ? "bg-[color-mix(in_srgb,var(--bg)_6%,transparent)]" : "bg-[var(--soft)]"}`}><div><div className="text-lg font-medium tracking-[-0.02em]">{title}</div><div className={`mt-1 mono text-[11px] uppercase tracking-[0.16em] ${dark ? "opacity-60" : "text-[var(--muted)]"}`}>{note}</div></div>{children}</div>;
}
function Btn({ children, disabled, onClick, busy, dark }: { children: React.ReactNode; disabled?: boolean; onClick: () => void; busy?: boolean; dark?: boolean }) {
  const cls = dark
    ? "inline-flex items-center gap-2 rounded-full bg-[var(--bg)] px-4 py-2 mono text-[11px] uppercase tracking-[0.18em] text-[var(--ink)] transition-transform duration-200 hover:scale-[1.02] disabled:opacity-30 disabled:hover:scale-100"
    : "inline-flex items-center gap-2 rounded-full bg-[var(--ink)] px-4 py-2 mono text-[11px] uppercase tracking-[0.18em] text-[var(--bg)] transition-transform duration-200 hover:scale-[1.02] disabled:opacity-30 disabled:hover:scale-100";
  return <button disabled={disabled} onClick={onClick} className={cls}>{busy && <span className="inline-block h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />}{busy ? "Submitting" : children}</button>;
}
