"use client";
import Link from "next/link";
import { ARENA_ADDRESS, short } from "../../lib/arena";

type Props = { active: "lobby" | "board" | "result" | "signed-flow"; children: React.ReactNode };

const links = [
  { href: "/", key: "lobby", label: "Lobby", note: "Find or create a duel" },
  { href: "/board", key: "board", label: "Board", note: "Fire and reveal moves" },
  { href: "/signed-flow", key: "signed-flow", label: "Signed actions", note: "Inspect real PQC calls" },
  { href: "/result", key: "result", label: "Result", note: "Check settlement" },
] as const;

export function Shell({ active, children }: Props) {
  return (
    <main className="min-h-screen px-6 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-[1320px]">
        <nav className="reveal flex flex-col gap-6 pb-10 md:flex-row md:items-end md:justify-between">
          <div>
            <Link href="/" className="block text-3xl font-medium tracking-[-0.04em] md:text-4xl">QoreArena</Link>
            <p className="mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">A two-player guessing game. Pick a secret square, take turns firing shots, and the first hit wins the pot.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {links.map((l) => {
              const on = active === l.key;
              return (
                <Link
                  key={l.key}
                  href={l.href}
                  className={`group relative rounded-full px-5 py-3 transition-all duration-300 ${on ? "bg-[var(--ink)] text-[var(--bg)] shadow-[0_8px_24px_color-mix(in_srgb,var(--ink)_18%,transparent)]" : "bg-[var(--soft)] text-[var(--muted)] hover:-translate-y-0.5 hover:text-[var(--ink)]"}`}
                >
                  <div className="text-sm font-medium tracking-[-0.01em]">{l.label}</div>
                  <div className={`mono mt-0.5 text-[10px] uppercase tracking-[0.16em] transition-opacity duration-300 ${on ? "opacity-70" : "opacity-60 group-hover:opacity-100"}`}>{l.note}</div>
                </Link>
              );
            })}
          </div>
        </nav>
        <div className="reveal" style={{ animationDelay: "80ms" }}>{children}</div>
        <footer className="mt-24 flex flex-col gap-2 pb-8 text-[var(--muted)] md:flex-row md:items-center md:justify-between">
          <p className="mono text-[11px] uppercase tracking-[0.2em]">Real chain data / 9800</p>
          <p className="mono text-[11px] tracking-[0.08em]">{short(ARENA_ADDRESS)}</p>
        </footer>
      </div>
    </main>
  );
}
