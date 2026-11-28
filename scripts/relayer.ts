/**
 * Relayer: submits signed Arena actions from a funded account with its own scoped EVM window.
 * Usage:
 *   npm run relayer -- --open-window --arena 0x...
 *   npm run relayer -- --submit '{"action":"create","matchId":"0","stake":"1","boardRoot":"0x...","player":"0x...","sig":"0x..."}'
 *   npm run relayer -- --submit-file /tmp/action.json
 * Secrets are read from .env only; never printed.
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner,
  getNetwork,
  fetchPqcStatus,
  isRegisteredPqcKey,
  openEvmWindowMsg,
  unifiedAccountFromSeed,
  isValidRecoveryCode,
} from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";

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
] as const;

type Action =
  | { action: "create"; stake: string; boardRoot: Hex; player: Hex; sig: Hex }
  | { action: "join"; matchId: string; boardRoot: Hex; player: Hex; sig: Hex }
  | { action: "fire"; matchId: string; cell: string; player: Hex; sig: Hex }
  | { action: "reveal"; matchId: string; cell: string; hit: boolean; merkleProof: Hex[]; player: Hex; sig: Hex };

function env(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} in environment (.env)`);
  return v;
}

function opt(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v || undefined;
}

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function loadAction(): Action {
  const file = arg("--submit-file");
  const raw = file ? readFileSync(file, "utf8") : arg("--submit");
  if (!raw) throw new Error("Provide --submit '<json>' or --submit-file <path>");
  const parsed = JSON.parse(raw) as Action;
  if (!parsed || typeof parsed.action !== "string") throw new Error("Invalid action JSON");
  return parsed;
}

async function main() {
  const arena = (arg("--arena") || opt("ARENA_ADDRESS")) as Hex | undefined;
  const net = getNetwork((opt("QORE_NETWORK") as "testnet" | "mainnet") ?? "testnet");
  const rest = opt("QORE_REST_URL") || net.endpoints.rest;
  const evmRpc = opt("QORE_RPC_URL") || net.endpoints.evmRpc;
  const pk = env("PRIVATE_KEY");
  if (!/^0x[0-9a-fA-F]{64}$/.test(pk)) throw new Error("PRIVATE_KEY must be 0x + 64 hex chars");
  const recovery = opt("QORE_PQC_RECOVERY_CODE");
  const mnemonic = opt("QORE_MNEMONIC");

  if (net.evmChainId === undefined) throw new Error("Missing evmChainId in network config");
  const chain = {
    id: net.evmChainId, name: net.chainId,
    nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
    rpcUrls: { default: { http: [evmRpc] } },
  };
  const account = privateKeyToAccount(pk as Hex);
  const publicClient = createPublicClient({ chain, transport: http(evmRpc) });
  const walletClient = createWalletClient({ account, chain, transport: http(evmRpc) });

  if (process.argv.includes("--open-window")) {
    if (!arena) throw new Error("--open-window requires --arena or ARENA_ADDRESS");
    if (!recovery && !mnemonic) throw new Error("Need QORE_PQC_RECOVERY_CODE or QORE_MNEMONIC to open window");
    const acc = mnemonic
      ? await (await import("@qorechain/sdk")).deriveUnifiedAccount(mnemonic, 0)
      : unifiedAccountFromSeed(Uint8Array.from(Buffer.from(pk.slice(2), "hex")), { recoveryCode: recovery! });
    if (recovery && !isValidRecoveryCode(recovery)) throw new Error("Invalid QORE_PQC_RECOVERY_CODE");
    const pqc = await fetchPqcStatus({ rest, address: acc.cosmos });
    if (!pqc.registered || !isRegisteredPqcKey(pqc, acc.pqc.publicKey)) throw new Error("PQC key not registered for this account/key");
    const aRes = await fetch(`${rest}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
    if (!aRes.ok) throw new Error(`account query failed: HTTP ${aRes.status}`);
    const body = await aRes.json() as { account?: Record<string, unknown> };
    const base = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
    const accountNumber = BigInt(base.account_number ?? "0");
    const sequence = BigInt(base.sequence ?? "0");
    const blocks = BigInt(opt("QORE_WINDOW_BLOCKS") ?? "600");
    const maxTxs = BigInt(opt("QORE_WINDOW_TXS") ?? "5");
    const maxValue = evmWindowCost({ gas: 3_000_000n, maxFeePerGas: 250_000_000_000n }) * maxTxs;
    const msg = openEvmWindowMsg({ sender: acc.cosmos, blocks, maxTxs, maxValue, allowedTargets: [arena] });
    const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest });
    const transport = await StargateClient.connect(opt("QORE_RPC_WS") || net.endpoints.rpc);
    try {
      const r = await signer.signAndBroadcast(transport, {
        chainId: net.chainId, accountNumber, sequence,
        fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" }, messages: [msg],
      });
      console.log(JSON.stringify({ ok: true, type: "open-window", tx: r.transactionHash, arena, blocks: blocks.toString(), maxTxs: maxTxs.toString() }));
    } finally { transport.disconnect(); }
    return;
  }

  if (!arena) throw new Error("--arena or ARENA_ADDRESS required for --submit");
  const action = loadAction();
  let hash: Hex;
  if (action.action === "create") {
    hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "create", args: [BigInt(action.stake), action.boardRoot, action.player, action.sig], value: BigInt(action.stake) });
  } else if (action.action === "join") {
    const match = await publicClient.readContract({ address: arena, abi: [{type:"function",name:"matches",stateMutability:"view",inputs:[{name:"",type:"uint256"}],outputs:[{name:"creator",type:"address"},{name:"joiner",type:"address"},{name:"stake",type:"uint256"},{name:"creatorRoot",type:"bytes32"},{name:"joinerRoot",type:"bytes32"},{name:"status",type:"uint8"},{name:"turn",type:"address"},{name:"pending",type:"bool"},{name:"cell",type:"uint256"},{name:"firingPlayer",type:"address"},{name:"lastAction",type:"uint256"}]}] as const, functionName: "matches", args: [BigInt(action.matchId)] });
    hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "join", args: [BigInt(action.matchId), action.boardRoot, action.player, action.sig], value: match[2] });
  } else if (action.action === "fire") {
    hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "fire", args: [BigInt(action.matchId), BigInt(action.cell), action.player, action.sig] });
  } else if (action.action === "reveal") {
    hash = await walletClient.writeContract({ account, chain, address: arena, abi: ARENA_ABI, functionName: "reveal", args: [BigInt(action.matchId), BigInt(action.cell), action.hit, action.merkleProof, action.player, action.sig] });
  } else {
    throw new Error(`Unsupported action: ${(action as { action: string }).action}`);
  }
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(JSON.stringify({ ok: receipt.status === "success", type: "submit", action: action.action, tx: hash, status: receipt.status }));
  if (receipt.status !== "success") process.exitCode = 1;
}

main().catch((err) => { console.error(err instanceof Error ? err.message : String(err)); process.exitCode = 1; });
