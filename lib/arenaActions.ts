"use client";
import { concat, encodeAbiParameters, encodePacked, hexToBytes, keccak256, parseAbiParameters, toHex, type Hex } from "viem";
import { pqSign } from "@qorechain/qoresign";
import { ARENA_ADDRESS, CHAIN_ID, publicClient, arenaAbi } from "./arena";

export const CHAIN_STR = "qorechain-diana";

export type PlayerAccount = { evm: Hex; pqcSecretKey: Uint8Array };

export function msgBytes(matchId: bigint, player: Hex, action: string, params: Hex, n: bigint): Hex {
  const msgData = encodeAbiParameters(parseAbiParameters("string, address, uint256, address, string, bytes, uint256"), [CHAIN_STR, ARENA_ADDRESS, matchId, player, action, params, n]);
  const prefix = new TextEncoder().encode("qorechain-msg-v1|qorechain-diana|arena|");
  return concat([toHex(prefix), msgData]);
}

export function leaf(matchId: bigint, cell: bigint, hit: boolean, defender: Hex) {
  return keccak256(encodePacked(["uint256", "uint256", "bool", "address"], [matchId, cell, hit, defender]));
}
function hashNode(left: Hex, right: Hex) { return keccak256(concat([left, right])); }
export function buildTree(matchId: bigint, targetCell: number, defender: Hex) {
  let level = Array.from({ length: 16 }, (_, cell) => leaf(matchId, BigInt(cell), cell === targetCell, defender));
  const levels = [level];
  while (level.length > 1) { const next: Hex[] = []; for (let i = 0; i < level.length; i += 2) next.push(hashNode(level[i], level[i + 1])); level = next; levels.push(level); }
  return { root: levels[levels.length - 1][0], levels };
}
export function proofFor(levels: Hex[][], cell: number) {
  const proof: Hex[] = []; let idx = cell;
  for (let d = 0; d < levels.length - 1; d++) { proof.push(levels[d][idx ^ 1]); idx >>= 1; }
  return proof;
}

async function signAction(acc: PlayerAccount, matchId: bigint, action: string, params: Hex) {
  const n = await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "nonce", args: [matchId, acc.evm] });
  const sig = pqSign(acc.pqcSecretKey, hexToBytes(msgBytes(matchId, acc.evm, action, params, n)));
  return toHex(sig) as Hex;
}

async function postRelayer(body: unknown) {
  const res = await fetch("/api/relayer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || !json.ok) throw new Error(json.error || `Relayer failed (${res.status})`);
  return json as { ok: true; tx: Hex; status: string; action: string };
}

export async function submitCreate(acc: PlayerAccount, stake: bigint, targetCell: number) {
  const matchId = await publicClient.readContract({ address: ARENA_ADDRESS, abi: arenaAbi, functionName: "nextMatchId" });
  const tree = buildTree(matchId, targetCell, acc.evm);
  const params = encodeAbiParameters(parseAbiParameters("uint256, bytes32"), [stake, tree.root]);
  const sig = await signAction(acc, matchId, "create", params);
  const out = await postRelayer({ action: "create", stake: stake.toString(), boardRoot: tree.root, player: acc.evm, sig });
  return { ...out, matchId, root: tree.root };
}

export async function submitJoin(acc: PlayerAccount, matchId: bigint, targetCell: number) {
  const tree = buildTree(matchId, targetCell, acc.evm);
  const params = encodeAbiParameters(parseAbiParameters("bytes32"), [tree.root]);
  const sig = await signAction(acc, matchId, "join", params);
  const out = await postRelayer({ action: "join", matchId: matchId.toString(), boardRoot: tree.root, player: acc.evm, sig });
  return { ...out, root: tree.root };
}

export async function submitFire(acc: PlayerAccount, matchId: bigint, cell: number) {
  const params = encodeAbiParameters(parseAbiParameters("uint256"), [BigInt(cell)]);
  const sig = await signAction(acc, matchId, "fire", params);
  return postRelayer({ action: "fire", matchId: matchId.toString(), cell: String(cell), player: acc.evm, sig });
}

export async function submitReveal(acc: PlayerAccount, matchId: bigint, cell: number, hit: boolean, targetCell: number) {
  const tree = buildTree(matchId, targetCell, acc.evm);
  const merkleProof = proofFor(tree.levels, cell);
  const params = encodeAbiParameters(parseAbiParameters("uint256, bool, bytes32[]"), [BigInt(cell), hit, merkleProof]);
  const action = hit ? "reveal-hit" : "reveal-miss";
  const sig = await signAction(acc, matchId, action, params);
  return postRelayer({ action: "reveal", matchId: matchId.toString(), cell: String(cell), hit, merkleProof, player: acc.evm, sig });
}
