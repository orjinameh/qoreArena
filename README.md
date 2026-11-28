# QoreArena

**A post-quantum, on-chain hidden-target duel built on QoreChain Diana.**

Two players hide a secret square, stake QOR, take turns firing, and prove hit/miss with ML-DSA-87 signatures verified by QoreChain PQC precompiles. Real chain data. Real signed transactions. No mocks.

> Built for **QoreChain: Build Before QDay**.

[Live app](https://qore-arena.vercel.app) · [Judge demo](./submission/JUDGE_DEMO.md) · [Live proof](./submission/PROOF.md) · [Demo video (YouTube)](https://youtu.be/brUpifVTpDc) · [Screenshots](#screenshots) · [Submission summary](./submission/SUBMISSION.md)

---

## Why it matters

QDay makes quantum-safe signatures practical, not optional. QoreArena uses QoreChain’s PQC stack where it matters: **every player action is signed with ML-DSA-87** and verified on-chain through `pqcVerify`/`pqcKeyStatus`. The game flow is simple for users, but the trust model is post-quantum from action signing to settlement.

**Judge question: “Why does a duel need post-quantum signatures?”** Stakes and move records are signed commitments that must stay non-repudiable for as long as funds are locked. A forgeable signature would let someone later dispute a fire or reveal, or fabricate one, and claim the pot. ML-DSA-87 keeps that evidence binding even against a future quantum attacker, and the contract verifies the key and signature on chain before it moves funds.

## Live on-chain proof (Diana testnet)

- **Network**: `qorechain-diana`, EVM chain id `9800`
- **Arena contract**: [`0xb21d35f85fece95d6995c19a24cd96f368265c4a`](https://diana-explorer.qorechain.com/address/0xb21d35f85fece95d6995c19a24cd96f368265c4a)
- **Finished match**: #9 (status `Finished`, creator won, credits `2000000000000`)

| Step | Tx | Status |
|---|---|---|
| Create | `0x669bb863f90692c6fb717120fbc0364506ee818751557c962ac7b264dc495df2` | success |
| Join | `0x19a56205016fbc9637cd32c665005e25f591d6cb651bd9681b325d44f031eb36` | success |
| Fire | `0xa3620280499d6d5ba3601b666cffb4ff1269b94da8eed35724bfa6b63e69c6f0` | success |
| Reveal | `0x24a8b4d1569b774ca0e7a1b1126a2e3c5ab6727ef4400ccba7cb7715488ff70b` | success |

Full evidence: [submission/PROOF.md](./submission/PROOF.md).

**Negative proof (tampered signature):** the same `create` call with one byte of the 4627-byte ML-DSA-87 signature flipped reverted on chain with `bad signature` at block `10907476` — tx [`0xae4351fb8230dcf5f2bd5923453f61af2f23b03179cb6fef63549999c24e625c`](https://diana-explorer.qorechain.com/tx/0xae4351fb8230dcf5f2bd5923453f61af2f23b03179cb6fef63549999c24e625c) (status `0`). No match was created; `nextMatchId` stayed `10`. This proves the contract rejects tampered PQC signatures, not just accepts valid ones.

## Screenshots

| Lobby | Board | Result |
|---|---|---|
| ![Lobby](./submission/screenshots/lobby.png) | ![Board](./submission/screenshots/board.png) | ![Result](./submission/screenshots/result.png) |

Mobile: ![Lobby mobile](./submission/screenshots/lobby-mobile.png)

## Demo

- **Hosted video (YouTube, ~51 s)**: https://youtu.be/brUpifVTpDc
- **Source files**: [submission/demo.mp4](./submission/demo.mp4) · [submission/demo.webm](./submission/demo.webm)
- **Script/captions**: [submission/DEMO_SCRIPT.md](./submission/DEMO_SCRIPT.md)
- **Social copy**: [submission/X_POSTS.md](./submission/X_POSTS.md)

> The demo includes voiceover narration and on-screen captions covering the real on-chain flow.

## How it works

1. **Create** — Player A picks a secret cell (0–15), commits a Merkle root, stakes QOR, and signs the create action with ML-DSA-87.
2. **Join** — Player B commits their own root, matches stake, and signs the join action.
3. **Fire** — The active player fires at a cell; action is PQC-signed and recorded on-chain.
4. **Reveal** — Defender proves hit/miss with a bit-indexed Merkle proof; contract verifies proof and signature.
5. **Settle** — First hit wins; credits are recorded on-chain.

### PQC / contract details

- **Precompiles**: `pqcVerify` (`0x0000000000000000000000000000000000000a01`), `pqcKeyStatus` (`0x0000000000000000000000000000000000000a02`)
- **Message format**: `qorechain-msg-v1|qorechain-diana|arena|` + ABI-encoded `(CHAIN_ID, address(this), matchId, player, action, params, nonce)`
- **Signature**: ML-DSA-87 via `@qorechain/qoresign` (`pqSign`), raw message bytes (not hashed)
- **Safety**: contract checks precompile return length and fails closed; validates key registration/algorithm/possession proof
- **Merkle proof**: bit-indexed, depth 4, 16 cells — `keccak256(left,right)` by cell bit

## Architecture

```text
Browser UI (Next.js)
  ├─ reads real match state via viem/public RPC
  ├─ signs PQC action in-browser (key stays in memory)
  └─ POST /api/relayer (signed payload)
        └─ Relayer (funded account, open EVM window)
              └─ Arena.sol on QoreChain Diana
                    ├─ pqcKeyStatus precompile
                    └─ pqcVerify precompile
```

## Stack

- **Contracts**: Solidity, Foundry
- **Web**: Next.js App Router, TypeScript, Tailwind
- **Chain**: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign`, `viem`
- **Network**: QoreChain Diana testnet (9800)

## Quickstart

### Prereqs

- Node 20+
- Foundry (`curl -L https://foundry.paradigm.xyz | bash && foundryup`)

### Install

```bash
npm install
npm run forge-std
cp .env.example .env
```

Fill `.env` locally. **Never commit secrets, mnemonics, or recovery codes.**

### Environment

| Var | Purpose |
|---|---|
| `PRIVATE_KEY` | Relayer/funder EVM private key (`0x` + 64 hex) |
| `QORE_PQC_RECOVERY_CODE` | QRC1 recovery code for relayer PQC key |
| `QORE_NETWORK` | `testnet` |
| `QORE_REST_URL` | `https://api-testnet.qore.host` |
| `QORE_RPC_URL` | `https://evm-testnet.qore.host` |
| `NEXT_PUBLIC_ARENA_ADDRESS` | Deployed Arena contract |
| `NEXT_PUBLIC_QORE_RPC_URL` | Browser RPC |
| `QORE_WINDOW_BLOCKS` / `QORE_WINDOW_TXS` | Optional window sizing |

### Run

```bash
# Tests
export PATH="$PATH:$HOME/.foundry/bin"
npm test          # Foundry contracts: 28 passed
npm run test:web  # arena action encoding/proofs

# Build (Vercel runs `npm run build`)
npm run build          # Next.js app
npm run build:web      # alias for `npm run build`
npm run build:contracts # Foundry contracts; needs `forge` on PATH
npm run typecheck

# Web
npm run dev       # http://localhost:3000
```

Before live txs, open a relayer EVM window:

```bash
npm run relayer -- --open-window --arena 0xb21d35f85fece95d6995c19a24cd96f368265c4a
```

## Project layout

```text
app/                  Next.js routes + UI components
  api/relayer/        Server-side signed-action submission
lib/                  Chain reads, action encoding, PQC signing helpers
scripts/relayer.ts    CLI relayer / window open
src/Arena.sol         Arena contract
test/                 Foundry tests + web action tests
submission/           Hackathon proof, screenshots, demo, posts
```

## Security / integrity notes

- UI displays real chain data only; empty/loading/error states are explicit.
- Browser-entered keys stay in memory; relayer secrets stay in `.env`.
- Relayer endpoint validates payload shape/types and returns friendly window/funds errors.
- The in-browser **Make your move** panel is a developer/demo tool, not the player-facing wallet flow: it asks for a local game key and recovery code, requires a registered ML-DSA-87 key and an open funded relayer window, and keeps keys in memory only. Judges should use the read-only screens plus the demo video; a production player flow would use a wallet adapter.
- Deploy contracts before opening a scoped EVM window (scoped windows refuse contract creation).

## Submission checklist

- [x] Real QoreChain Diana deployment
- [x] PQC-signed player actions
- [x] On-chain create/join/fire/reveal proof
- [x] Screenshots + demo video
- [x] Tests passing
- [x] Reproduction steps
- [x] No secrets committed
