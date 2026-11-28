# AI Usage

QoreArena was built and documented with AI assistance. This file records what the AI did so the build is reproducible and auditable.

## Tools

- OpenCode coding agent (Big Pickle) for code, tests, scripts and documentation.
- Image generation was attempted for the cover; credentials were unavailable, so the cover was produced locally from an SVG using Sharp (`submission/cover.png`, 1600x900, two brand colors).

## Where AI helped

- `src/Arena.sol` and `test/Arena.t.sol`: contract design, Merkle proof verification, PQC precompile checks and the Foundry test suite.
- `app/`: Next.js App Router UI, real-chain reads, explicit loading/empty/error states, and PQC action signing helpers in `lib/`.
- `scripts/relayer.ts` and `scripts/window.ts`: signing, scoped EVM window setup and action submission CLI.
- `submission/`: proof, demo script, social copy and this registration content, written from the verified on-chain record in `submission/PROOF.md`.
- Live verification: queried Diana REST/RPC for balance, account sequence, PQC key status and the proof transaction; no values were invented.

## Verification performed

- `npm test` — 28 Foundry tests passing.
- `npm run test:web`, `npm run typecheck`, `npm run build:web` — passing.
- On-chain create/join/fire/reveal for match 9 confirmed on `qorechain-diana` (chain 9800).
- QoreX control proof: 1 uqor self-send with memo `bbqd-link:w017STSgwG2Z`, tx `C257F40FA631558C2F63A224AA29139E1E486597D2EAD2746C39E306B9FABCA8`, code 0.

## Boundaries

- AI did not create or commit secrets. `.env` is gitignored; only `.env.example` with a zero placeholder key is committed.
- Every chain value shown in the UI or submission comes from a live query or a recorded transaction; there are no mocked chain results.
