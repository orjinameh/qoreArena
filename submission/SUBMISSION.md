# QoreArena — Build Before QDay Submission

## One-liner

QoreArena is a two-player on-chain hidden-target duel on QoreChain Diana where every move is ML-DSA-87 PQC-signed and verified on-chain.

## What it is

Two players each hide one secret square on a 16-square board and stake QOR. They take turns firing shots. The defender reveals hit/miss with a Merkle proof. First hit wins the pot. The UI reads real chain state and submits signed actions through a relayer.

## Why it fits QoreChain / QDay

- **Post-quantum signatures**: player actions are signed with `@qorechain/qoresign` (ML-DSA-87) and verified by the Arena contract through PQC precompiles.
- **QoreChain-native constraints**: handles PQC key status, possession proof, scoped EVM windows, and Diana testnet deployment.
- **Real, not mocked**: lobby/board/result screens render on-chain match data or explicit loading/empty/error states.

## Live Proof

- **Contract**: `0xb21d35f85fece95d6995c19a24cd96f368265c4a` (Diana, 9800)
- **Match 9 create**: `0x669bb863f90692c6fb717120fbc0364506ee818751557c962ac7b264dc495df2`
- **Match 9 join**: `0x19a56205016fbc9637cd32c665005e25f591d6cb651bd9681b325d44f031eb36`
- **Match 9 fire**: `0xa3620280499d6d5ba3601b666cffb4ff1269b94da8eed35724bfa6b63e69c6f0`
- **Match 9 reveal**: `0x24a8b4d1569b774ca0e7a1b1126a2e3c5ab6727ef4400ccba7cb7715488ff70b`
- **Result**: match 9 finished on-chain, status 2, creator credits `2000000000000`.

See [PROOF.md](./PROOF.md) for full tx/match details.

## Demo Materials

- Screenshots: [screenshots/lobby.png](./screenshots/lobby.png), [screenshots/board.png](./screenshots/board.png), [screenshots/result.png](./screenshots/result.png), [screenshots/lobby-mobile.png](./screenshots/lobby-mobile.png)
- Demo video (hosted): https://youtu.be/brUpifVTpDc (~51 s)
- Demo video (source files): [demo.mp4](./demo.mp4) / [demo.webm](./demo.webm)
- Demo script: [DEMO_SCRIPT.md](./DEMO_SCRIPT.md)
- X posts: [X_POSTS.md](./X_POSTS.md)

The demo video includes AI voiceover narration and on-screen captions explaining the real on-chain create/join/fire/reveal flow.

## How to Run

```bash
cp .env.example .env   # fill local secrets, never commit
npm install
npm run forge-std
export PATH="$PATH:$HOME/.foundry/bin"
npm test
npm run test:web
npm run dev
```

Before live actions:

```bash
npm run relayer -- --open-window --arena 0xb21d35f85fece95d6995c19a24cd96f368265c4a
```

## Repo / Stack

- Solidity + Foundry tests
- Next.js App Router + TypeScript + Tailwind
- `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qoresign`, `viem`
