import assert from "node:assert/strict";
import { encodeAbiParameters, keccak256, parseAbiParameters, type Hex } from "viem";
import { buildTree, leaf, msgBytes, proofFor } from "../lib/arenaActions.ts";
import { arenaWriteAbi, formatQor, PROOF_TXS, secretCellFromRoot, statusLabel } from "../lib/arena.ts";

const player = "0x0000000000000000000000000000000000000001" as Hex;
const params = encodeAbiParameters(parseAbiParameters("uint256"), [3n]);
const msg = msgBytes(7n, player, "fire", params, 9n);
assert.ok(msg.startsWith("0x"));
assert.ok(msg.includes(Buffer.from("qorechain-msg-v1|qorechain-diana|arena|").toString("hex")));

const defender = "0x0000000000000000000000000000000000000002" as Hex;
assert.match(leaf(1n, 5n, true, defender), /^0x[0-9a-fA-F]{64}$/);
const { root, levels } = buildTree(1n, 5, defender);
const proof = proofFor(levels, 5);
assert.equal(proof.length, 4);
let cur = leaf(1n, 5n, true, defender);
for (let bit = 0; bit < 4; bit++) {
  const p = proof[bit];
  const left = (5n >> BigInt(bit)) & 1n ? p : cur;
  const right = (5n >> BigInt(bit)) & 1n ? cur : p;
  cur = keccak256((left + right.slice(2)) as Hex);
}
assert.equal(cur, root);
assert.equal(formatQor(1n), "1 wei");
assert.equal(formatQor(10n ** 12n), "0.000001 QOR");
assert.equal(formatQor(10n ** 18n), "1 QOR");
assert.equal(statusLabel(2), "Finished");
assert.deepEqual(PROOF_TXS.map((t) => t.label), ["Create", "Join", "Fire", "Reveal"]);
for (const tx of PROOF_TXS) assert.match(tx.hash, /^0x[0-9a-f]{64}$/);
assert.deepEqual(arenaWriteAbi.map((f) => f.name), ["create", "join", "fire", "reveal"]);
assert.equal(secretCellFromRoot(9n, buildTree(9n, 7, defender).root, defender), 7);
console.log("arenaActions tests ok");
