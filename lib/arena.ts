import { createPublicClient, formatEther, http, type Hex } from "viem";

export const ARENA_ADDRESS = (process.env.NEXT_PUBLIC_ARENA_ADDRESS || "0xb21d35f85fece95d6995c19a24cd96f368265c4a").toLowerCase() as Hex;
export const RPC_URL = process.env.NEXT_PUBLIC_QORE_RPC_URL || "https://evm-testnet.qore.host";
export const CHAIN_ID = 9800;
export const MAX_CELLS = 16;
export const ZERO: Hex = "0x0000000000000000000000000000000000000000";

export const EXPLORER = "https://diana-explorer.qorechain.com";
export const PROOF_TXS = [
  { label: "Create", hash: "0x669bb863f90692c6fb717120fbc0364506ee818751557c962ac7b264dc495df2" as Hex },
  { label: "Join", hash: "0x19a56205016fbc9637cd32c665005e25f591d6cb651bd9681b325d44f031eb36" as Hex },
  { label: "Fire", hash: "0xa3620280499d6d5ba3601b666cffb4ff1269b94da8eed35724bfa6b63e69c6f0" as Hex },
  { label: "Reveal", hash: "0x24a8b4d1569b774ca0e7a1b1126a2e3c5ab6727ef4400ccba7cb7715488ff70b" as Hex },
];

export const arenaAbi = [
  { type: "function", name: "nextMatchId", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "matches", stateMutability: "view", inputs: [{ name: "", type: "uint256" }], outputs: [
    { name: "creator", type: "address" }, { name: "joiner", type: "address" }, { name: "stake", type: "uint256" },
    { name: "creatorRoot", type: "bytes32" }, { name: "joinerRoot", type: "bytes32" }, { name: "status", type: "uint8" },
    { name: "turn", type: "address" }, { name: "pending", type: "bool" }, { name: "cell", type: "uint256" },
    { name: "firingPlayer", type: "address" }, { name: "lastAction", type: "uint256" },
  ]},
  { type: "function", name: "fired", stateMutability: "view", inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }, { name: "", type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "credits", stateMutability: "view", inputs: [{ name: "", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "nonce", stateMutability: "view", inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "event", name: "Finished", inputs: [
    { name: "matchId", type: "uint256", indexed: true }, { name: "winner", type: "address", indexed: false }, { name: "amount", type: "uint256", indexed: false },
  ]},
] as const;

export const publicClient = createPublicClient({
  chain: { id: CHAIN_ID, name: "QoreChain Diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [RPC_URL] } } },
  transport: http(RPC_URL),
});

export type MatchView = {
  id: bigint; creator: Hex; joiner: Hex; stake: bigint; status: number; turn: Hex; pending: boolean; cell: bigint; firingPlayer: Hex; lastAction: bigint;
};

export function short(a: string) { return a && a.length > 10 ? a.slice(0, 6) + "…" + a.slice(-4) : a || "—"; }
export function statusLabel(s: number) { return ["Waiting", "Active", "Finished"][s] ?? "Unknown"; }
export function formatQor(wei: bigint) {
  if (wei > 0n && wei < 1_000_000_000_000n) return `${wei.toString()} wei`;
  const s = formatEther(wei);
  const [i, d = ""] = s.split(".");
  const trimmed = d.replace(/0+$/, "");
  const clean = trimmed ? `${i}.${trimmed}` : i;
  return `${clean} QOR`;
}

export async function fetchLobby(): Promise<MatchView[]> {
  const next = await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "nextMatchId" });
  const rows = await Promise.all(Array.from({ length: Number(next) }, (_, i) => BigInt(i)).map(async (id) => {
    const m = await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "matches", args: [id] });
    if (m[2] === 0n) return null;
    return { id, creator: m[0], joiner: m[1], stake: m[2], status: m[5], turn: m[6], pending: m[7], cell: m[8], firingPlayer: m[9], lastAction: m[10] } as MatchView;
  }));
  return rows.filter((m): m is MatchView => m !== null).reverse();
}

export async function fetchMatch(id: bigint): Promise<MatchView | null> {
  const m = await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "matches", args: [id] });
  if (m[2] === 0n) return null;
  return { id, creator: m[0], joiner: m[1], stake: m[2], status: m[5], turn: m[6], pending: m[7], cell: m[8], firingPlayer: m[9], lastAction: m[10] };
}

export async function fetchFiredCells(id: bigint, player: Hex): Promise<boolean[]> {
  return Promise.all(Array.from({ length: MAX_CELLS }, (_, i) => BigInt(i)).map((c) =>
    publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "fired", args: [id, player, c] })
  ));
}

let deployBlockPromise: Promise<bigint> | null = null;

async function findDeploymentBlock(address: Hex): Promise<bigint> {
  const latest = await publicClient.getBlockNumber();
  let lo = 0n;
  let hi = latest;
  let ans = latest;
  while (lo <= hi) {
    const mid = (lo + hi) / 2n;
    const code = await publicClient.getCode({ address, blockNumber: mid });
    if (code && code !== "0x") {
      ans = mid;
      hi = mid - 1n;
    } else {
      lo = mid + 1n;
    }
  }
  return ans;
}

function getDeployBlock(address: Hex) {
  if (!deployBlockPromise) deployBlockPromise = findDeploymentBlock(address);
  return deployBlockPromise;
}

type FinishedLog = { winner: Hex; amount: bigint; txHash: Hex };

async function getFinishedLogs(id: bigint): Promise<FinishedLog[]> {
  const [from, latest] = await Promise.all([getDeployBlock(ARENA_ADDRESS), publicClient.getBlockNumber()]);
  const logs: FinishedLog[] = [];
  const step = 10_000n;
  for (let start = from; start <= latest; start += step) {
    const end = start + step - 1n > latest ? latest : start + step - 1n;
    const chunk = await publicClient.getContractEvents({
      address: ARENA_ADDRESS,
      abi: arenaAbi,
      eventName: "Finished",
      args: { matchId: id },
      fromBlock: start,
      toBlock: end,
    });
    for (const log of chunk) {
      if (log.args.winner && log.args.amount !== undefined && log.transactionHash) {
        logs.push({ winner: log.args.winner, amount: log.args.amount, txHash: log.transactionHash });
      }
    }
  }
  return logs;
}

export async function fetchMatchResult(id: bigint) {
  const [match, logs] = await Promise.all([fetchMatch(id), getFinishedLogs(id)]);
  if (!match) return { match: null, finished: null, winnerCredit: null };
  const finished = logs[logs.length - 1] ?? null;
  const winnerCredit = finished
    ? await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "credits", args: [finished.winner] })
    : null;
  return { match, finished, winnerCredit };
}
