# QoreArena

Two-player hidden-target duel on QoreChain Diana (`qorechain-diana`, EVM chain id `9800`).
Contracts use QoreChain PQC precompiles (`pqcVerify` / `pqcKeyStatus`) for player-signed Arena actions. A funded relayer submits EVM transactions.

## Stack

- Solidity / Foundry (`src/Arena.sol`, `test/`, `script/`)
- Next.js App Router + TypeScript + Tailwind (`app/`, `lib/`)
- QoreChain SDKs: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign`
- viem for EVM reads/writes

## Setup

Prereqs: Node 20+, Foundry (`foundryup`), and `curl -L https://foundry.paradigm.xyz | bash` if needed.

```bash
npm install
npm run forge-std
cp .env.example .env   # fill required values; never commit .env
```

## Environment

`.env` is local only and gitignored. Required/used values:

- `PRIVATE_KEY` - relayer/funder EVM private key (`0x` + 64 hex). Also used by scripts.
- `QORE_PQC_RECOVERY_CODE` - QRC1 recovery code for the relayer account PQC key.
- `QORE_NETWORK` - `testnet` for Diana.
- `QORE_REST_URL` - default `https://api-testnet.qore.host`.
- `QORE_RPC_URL` - default `https://evm-testnet.qore.host`.
- `NEXT_PUBLIC_ARENA_ADDRESS` - deployed Arena address.
- `NEXT_PUBLIC_QORE_RPC_URL` - RPC used by browser reads.
- `QORE_WINDOW_BLOCKS`, `QORE_WINDOW_TXS` - optional window sizing for relayer window open.

Never print or commit secrets, mnemonics, or recovery codes.

## Commands

```bash
# Contracts
npm test                  # forge test
npm run build             # forge build
npm run typecheck         # tsc --noEmit

# QoreChain window / deploy helpers
npm run window -- status
npm run window -- open
npm run deploy:testnet

# Relayer (funded account with scoped EVM window)
npm run relayer -- --open-window --arena 0x...
npm run relayer -- --submit-file /tmp/action.json

# Web
npm run dev               # Next.js dev server
npm run build:web         # Next.js production build
```

## Web UI

Routes:
- `/` Lobby - real on-chain match list.
- `/board` Board - real match/fire state by match ID.
- `/result` Result - real match status, Finished event, winner credits.

Player actions (Create/Join/Fire/Reveal):
- User enters private key + QRC1 recovery code in browser.
- Browser derives PQC key, signs Arena action bytes, and posts signed payload to `/api/relayer`.
- Relayer API submits the EVM tx from the funded server account with its scoped EVM window.
- Keys entered in UI are kept in browser memory only; relayer secrets stay in `.env`.

UI shows loading, empty, and error states and only real chain data.

## Notes

- Deploy Arena before opening a scoped EVM window; scoped windows refuse contract creation.
- `pqcVerify` message is raw bytes: `qorechain-msg-v1|qorechain-diana|arena|` + abi-encoded `(CHAIN_ID, address(this), matchId, player, action, params, nonce)`.
- Inactive precompiles return success with empty data; contract checks return length and fails closed.
- Testnet only. Write precompile/contract addresses in lowercase in Solidity.
