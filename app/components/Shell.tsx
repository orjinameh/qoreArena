"use client";
import Link from "next/link";
import { ARENA_ADDRESS, short } from "../../lib/arena";

type Props = { title: string; active: "lobby" | "board" | "result"; children: React.ReactNode };

const links = [
  { href: "/", key: "lobby", label: "Lobby" },
  { href: "/board", key: "board", label: "Board" },
  { href: "/result", key: "result", label: "Result" },
] as const;

export function Shell({ title, active, children }: Props) {
  return (
    <main className="min-h-screen px-6 py-8 md:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 grid gap-6 border-b border-[#1f252b] pb-8 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="mono text-[11px] uppercase tracking-[0.24em] text-[#5a646e]">QoreChain Diana / 9800</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] md:text-6xl">{title}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-[#5a646e]">
              Real on-chain Arena data. <span className="mono text-[#1f252b]">{short(ARENA_ADDRESS)}</span>
            </p>
          </div>
          <nav className="flex gap-2">
            {links.map((l) => (
              <Link key={l.key} href={l.href} className={`border px-4 py-2 text-sm transition-colors ${active === l.key ? "border-[#1f252b] bg-[#1f252b] text-[#f5f3ef]" : "border-[#1f252b] text-[#1f252b] hover:bg-[#1f252b] hover:text-[#f5f3ef]"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
        </header>
        {children}
      </div>
    </main>
  );
}
