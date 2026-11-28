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

function env(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} in environment`);
  return v;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Action & { arena?: string };
    const arena = (body.arena || process.env.ARENA_ADDRESS || process.env.NEXT_PUBLIC_ARENA_ADDRESS || "0xb21d35f85fece95d6995c19a24cd96f368265c4a").toLowerCase() as Hex;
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
    } else if (body.action === "reveal") {
      hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "reveal", args: [BigInt(body.matchId), BigInt(body.cell), body.hit, body.merkleProof, body.player, body.sig], gas: 3_500_000n });
    } else {
      return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
    }
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    return NextResponse.json({ ok: receipt.status === "success", tx: hash, status: receipt.status, action: body.action });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
