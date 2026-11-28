"use client";
import { useState } from "react";
import { getNetwork, unifiedAccountFromSeed, isValidRecoveryCode } from "@qorechain/sdk";
import type { Hex } from "viem";
import { short, statusLabel, type MatchView } from "../../lib/arena";
import { submitCreate, submitFire, submitJoin, submitReveal, type PlayerAccount } from "../../lib/arenaActions";

type Props = { match: MatchView | null; onDone: () => Promise<void> | void };

export function ActionPanel({ match, onDone }: Props) {
  const [pk, setPk] = useState("");
  const [recovery, setRecovery] = useState("");
  const [account, setAccount] = useState<PlayerAccount | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [stake, setStake] = useState("1000000000000");
  const [target, setTarget] = useState("3");
  const [fireCell, setFireCell] = useState("7");
  const [revealHit, setRevealHit] = useState(true);

  function loadAccount() {
    setErr(null); setMsg(null);
    try {
      if (!/^0x[0-9a-fA-F]{64}$/.test(pk.trim())) throw new Error("Private key must be 0x + 64 hex chars");
      if (!isValidRecoveryCode(recovery.trim())) throw new Error("Invalid QRC1 recovery code");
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
  return (
    <section className="border border-[#1f252b] p-6 space-y-5">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#5a646e]">Player Actions</p>
        <p className="mt-2 text-sm text-[#5a646e]">Sign with your PQC key in-browser; relayer submits the EVM tx. Keys are not stored. Real chain data only.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm"><span className="mb-1 block text-[#5a646e]">Private key (0x…)</span>
          <input type="password" value={pk} onChange={e=>setPk(e.target.value)} className="mono w-full border border-[#1f252b] bg-transparent px-3 py-2 text-xs outline-none focus:bg-[#ece8e1]" /></label>
        <label className="text-sm"><span className="mb-1 block text-[#5a646e]">QRC1 recovery code</span>
          <input type="password" value={recovery} onChange={e=>setRecovery(e.target.value)} className="mono w-full border border-[#1f252b] bg-transparent px-3 py-2 text-xs outline-none focus:bg-[#ece8e1]" /></label>
      </div>
      <div className="flex gap-2 items-center">
        <button onClick={loadAccount} className="border border-[#1f252b] px-4 py-2 text-sm hover:bg-[#1f252b] hover:text-[#f5f3ef]">Load account</button>
        {account && <span className="mono text-xs text-[#5a646e]">{short(account.evm)}</span>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="border border-[#1f252b] p-4 space-y-3">
          <div className="text-sm font-medium">Create</div>
          <Input label="Stake (wei)" value={stake} onChange={setStake} />
          <Input label="Target cell (0-15)" value={target} onChange={setTarget} />
          <Btn disabled={!can} onClick={() => run("create", () => submitCreate(account!, BigInt(stake), Number(target)))} busy={busy==="create"}>Create match</Btn>
        </div>
        <div className="border border-[#1f252b] p-4 space-y-3">
          <div className="text-sm font-medium">Join</div>
          <div className="text-xs text-[#5a646e]">Match: {match ? `${match.id.toString()} (${statusLabel(match.status)})` : "load a match"}</div>
          <Input label="Target cell (0-15)" value={target} onChange={setTarget} />
          <Btn disabled={!can || !match} onClick={() => run("join", () => submitJoin(account!, match!.id, Number(target)))} busy={busy==="join"}>Join match</Btn>
        </div>
        <div className="border border-[#1f252b] p-4 space-y-3">
          <div className="text-sm font-medium">Fire</div>
          <Input label="Cell (0-15)" value={fireCell} onChange={setFireCell} />
          <Btn disabled={!can || !match} onClick={() => run("fire", () => submitFire(account!, match!.id, Number(fireCell)))} busy={busy==="fire"}>Fire</Btn>
        </div>
        <div className="border border-[#1f252b] p-4 space-y-3">
          <div className="text-sm font-medium">Reveal</div>
          <div className="text-xs text-[#5a646e]">Uses loaded match pending cell and your target cell for proof.</div>
          <Input label="Your target cell (0-15)" value={target} onChange={setTarget} />
          <label className="text-sm flex gap-2 items-center"><input type="checkbox" checked={revealHit} onChange={e=>setRevealHit(e.target.checked)} /> Hit</label>
          <Btn disabled={!can || !match} onClick={() => run("reveal", () => submitReveal(account!, match!.id, Number(match!.cell), revealHit, Number(target)))} busy={busy==="reveal"}>Reveal</Btn>
        </div>
      </div>

      {busy && <div className="text-sm text-[#5a646e]">Submitting {busy}…</div>}
      {msg && <div className="mono text-xs break-all border border-[#1f252b] p-3 text-[#1f252b]">{msg}</div>}
      {err && <div className="mono text-xs break-all border border-[#8b2e2e] bg-[#fff8f8] p-3 text-[#8b2e2e]">{err}</div>}
    </section>
  );
}

function Input({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="text-sm block"><span className="mb-1 block text-[#5a646e]">{label}</span><input value={value} onChange={e=>onChange(e.target.value)} className="mono w-full border border-[#1f252b] bg-transparent px-3 py-2 text-xs outline-none focus:bg-[#ece8e1]" /></label>;
}
function Btn({ children, disabled, onClick, busy }: { children: React.ReactNode; disabled?: boolean; onClick: () => void; busy?: boolean }) {
  return <button disabled={disabled} onClick={onClick} className="border border-[#1f252b] px-4 py-2 text-sm disabled:opacity-40 hover:bg-[#1f252b] hover:text-[#f5f3ef]">{busy ? "Submitting…" : children}</button>;
}
