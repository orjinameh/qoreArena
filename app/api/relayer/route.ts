import { NextResponse } from "next/server";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const runtime = "nodejs";

const ARENA_ABI = [
  { type: "function", name: "create", stateMutability: "payable", inputs: [
    { name: "stake", type: "uint256" }, { name: "boardRoot", type: "bytes32" },
    { name: "player", type: "address" }, { name: "sig", type: "bytes" },
  ], outputs: [] },
  { type: "function", name: "join", stateMutability: "payable", inputs: [
    { name: "matchId", type: "uint256" }, { name: "boardRoot", type: "bytes32" },
    { name: "player", type: "address" }, { name: "sig", type: "bytes" },
  ], outputs: [] },
  { type: "function", name: "fire", stateMutability: "nonpayable", inputs: [
    { name: "matchId", type: "uint256" }, { name: "cell", type: "uint256" },
    { name: "player", type: "address" }, { name: "sig", type: "bytes" },
  ], outputs: [] },
  { type: "function", name: "reveal", stateMutability: "nonpayable", inputs: [
    { name: "matchId", type: "uint256" }, { name: "cell", type: "uint256" },
    { name: "hit", type: "bool" }, { name: "merkleProof", type: "bytes32[]" },
    { name: "player", type: "address" }, { name: "sig", type: "bytes" },
  ], outputs: [] },
  { type: "function", name: "matches", stateMutability: "view", inputs: [{ name: "", type: "uint256" }], outputs: [
    { name: "creator", type: "address" }, { name: "joiner", type: "address" }, { name: "stake", type: "uint256" },
    { name: "creatorRoot", type: "bytes32" }, { name: "joinerRoot", type: "bytes32" }, { name: "status", type: "uint8" },
    { name: "turn", type: "address" }, { name: "pending", type: "bool" }, { name: "cell", type: "uint256" },
    { name: "firingPlayer", type: "address" }, { name: "lastAction", type: "uint256" },
  ]},
] as const;

type Action =
  | { action: "create"; stake: string; boardRoot: Hex; player: Hex; sig: Hex }
  | { action: "join"; matchId: string; boardRoot: Hex; player: Hex; sig: Hex }
  | { action: "fire"; matchId: string; cell: string; player: Hex; sig: Hex }
  | { action: "reveal"; matchId: string; cell: string; hit: boolean; merkleProof: Hex[]; player: Hex; sig: Hex };

const HEX_RE = /^0x[0-9a-fA-F]+$/;
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const BYTES32_RE = /^0x[0-9a-fA-F]{64}$/;

function env(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} in environment`);
  return v;
}

function bad(msg: string) { return NextResponse.json({ ok: false, error: msg }, { status: 400 }); }
function isHex(v: unknown): v is Hex { return typeof v === "string" && HEX_RE.test(v); }
function isAddr(v: unknown): v is Hex { return typeof v === "string" && ADDR_RE.test(v); }
function isBytes32(v: unknown): v is Hex { return typeof v === "string" && BYTES32_RE.test(v); }
function isUintStr(v: unknown): v is string { return typeof v === "string" && /^\d+$/.test(v); }

function parseAction(body: unknown): Action | Response {
  if (!body || typeof body !== "object") return bad("Invalid request body");
  const b = body as Record<string, unknown>;
  if (b.action === "create") {
    if (!isUintStr(b.stake) || !isBytes32(b.boardRoot) || !isAddr(b.player) || !isHex(b.sig)) return bad("Invalid create payload");
    return { action: "create", stake: b.stake, boardRoot: b.boardRoot, player: b.player, sig: b.sig };
  }
  if (b.action === "join") {
    if (!isUintStr(b.matchId) || !isBytes32(b.boardRoot) || !isAddr(b.player) || !isHex(b.sig)) return bad("Invalid join payload");
    return { action: "join", matchId: b.matchId, boardRoot: b.boardRoot, player: b.player, sig: b.sig };
  }
  if (b.action === "fire") {
    if (!isUintStr(b.matchId) || !isUintStr(b.cell) || !isAddr(b.player) || !isHex(b.sig)) return bad("Invalid fire payload");
    return { action: "fire", matchId: b.matchId, cell: b.cell, player: b.player, sig: b.sig };
  }
  if (b.action === "reveal") {
    if (!isUintStr(b.matchId) || !isUintStr(b.cell) || typeof b.hit !== "boolean" || !Array.isArray(b.merkleProof) || !b.merkleProof.every(isBytes32) || !isAddr(b.player) || !isHex(b.sig)) return bad("Invalid reveal payload");
    return { action: "reveal", matchId: b.matchId, cell: b.cell, hit: b.hit, merkleProof: b.merkleProof, player: b.player, sig: b.sig };
  }
  return bad("Unsupported action");
}

function friendlyError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("window") && (m.includes("evm") || m.includes("no open") || m.includes("exhaust"))) return "Relayer EVM window is closed or exhausted. Reopen the relayer window and try again.";
  if (m.includes("insufficient funds")) return "Relayer has insufficient funds for gas or stake. Fund the relayer and try again.";
  return message;
}

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = parseAction(raw);
    if (parsed instanceof Response) return parsed;
    const body = parsed;
    const arena = (process.env.ARENA_ADDRESS || process.env.NEXT_PUBLIC_ARENA_ADDRESS || "0xb21d35f85fece95d6995c19a24cd96f368265c4a").toLowerCase() as Hex;
    const rpc = process.env.QORE_RPC_URL || process.env.NEXT_PUBLIC_QORE_RPC_URL || "https://evm-testnet.qore.host";
    const pk = env("PRIVATE_KEY");
    if (!/^0x[0-9a-fA-F]{64}$/.test(pk)) throw new Error("PRIVATE_KEY must be 0x + 64 hex chars");
    const account = privateKeyToAccount(pk as Hex);
    const chain = { id: 9800, name: "QoreChain Diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } };
    const publicClient = createPublicClient({ chain, transport: http(rpc) });
    const walletClient = createWalletClient({ account, chain, transport: http(rpc) });

    let hash: Hex;
    if (body.action === "create") {
      hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "create", args: [BigInt(body.stake), body.boardRoot, body.player, body.sig], value: BigInt(body.stake), gas: 3_500_000n });
    } else if (body.action === "join") {
      const match = await publicClient.readContract({ address: arena, abi: ARENA_ABI, functionName: "matches", args: [BigInt(body.matchId)] });
      hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "join", args: [BigInt(body.matchId), body.boardRoot, body.player, body.sig], value: match[2], gas: 3_500_000n });
    } else if (body.action === "fire") {
      hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "fire", args: [BigInt(body.matchId), BigInt(body.cell), body.player, body.sig], gas: 3_000_000n });
    } else {
      hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "reveal", args: [BigInt(body.matchId), BigInt(body.cell), body.hit, body.merkleProof, body.player, body.sig], gas: 3_500_000n });
    }
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    return NextResponse.json({ ok: receipt.status === "success", tx: hash, status: receipt.status, action: body.action });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: friendlyError(message) }, { status: 500 });
  }
}
