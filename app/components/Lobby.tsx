"use client";
import { useEffect, useState } from "react";
import { fetchLobby, statusLabel, short, type MatchView } from "../../lib/arena";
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

  return (
    <Shell title="Lobby" active="lobby">
      <div className="mb-6 flex items-center justify-between gap-4">
        <p className="mono text-xs text-[#5a646e]">Matches from Arena contract</p>
        <button onClick={load} className="border border-[#1f252b] px-4 py-2 text-sm hover:bg-[#1f252b] hover:text-[#f5f3ef]">Refresh</button>
      </div>

      {loading && <StateBox>Loading matches from chain…</StateBox>}
      {!loading && error && <ErrorBox title="Failed to load lobby" message={error} />}
      {!loading && !error && matches?.length === 0 && <StateBox dashed>No matches found on chain. Create a match to populate the lobby.</StateBox>}
      {!loading && !error && matches && matches.length > 0 && (
        <div className="overflow-x-auto border border-[#1f252b]">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-[#ece8e1] text-[#5a646e]">
              <tr>
                <th className="p-4 font-medium">ID</th><th className="p-4 font-medium">Status</th><th className="p-4 font-medium">Stake (wei)</th>
                <th className="p-4 font-medium">Creator</th><th className="p-4 font-medium">Joiner</th><th className="p-4 font-medium">Turn</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.id.toString()} className="border-t border-[#1f252b] hover:bg-[#ece8e1]">
                  <td className="p-4 mono">{m.id.toString()}</td>
                  <td className="p-4">{statusLabel(m.status)}{m.pending ? " · pending reveal" : ""}</td>
                  <td className="p-4 mono">{m.stake.toString()}</td>
                  <td className="p-4 mono">{short(m.creator)}</td>
                  <td className="p-4 mono">{m.joiner === "0x0000000000000000000000000000000000000000" ? "—" : short(m.joiner)}</td>
                  <td className="p-4 mono">{m.status === 1 ? short(m.turn) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-8"><ActionPanel match={matches?.[0] ?? null} onDone={load} /></div>
    </Shell>
  );
}

function StateBox({ children, dashed }: { children: React.ReactNode; dashed?: boolean }) {
  return <div className={`p-8 text-sm text-[#5a646e] ${dashed ? "border border-dashed border-[#1f252b]" : "border border-[#1f252b]"}`}>{children}</div>;
}
function ErrorBox({ title, message }: { title: string; message: string }) {
  return <div className="border border-[#8b2e2e] bg-[#fff8f8] p-8 text-sm text-[#8b2e2e]"><p className="font-medium">{title}</p><p className="mt-2 mono text-xs break-all">{message}</p></div>;
}
