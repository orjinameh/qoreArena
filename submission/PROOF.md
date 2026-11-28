# QoreArena — Submission Proof

## Chain / Deployment

- **Network**: QoreChain Diana testnet (`qorechain-diana`, EVM chain id `9800`)
- **RPC**: `https://evm-testnet.qore.host`
- **REST**: `https://api-testnet.qore.host`
- **Arena contract**: `0xb21d35f85fece95d6995c19a24cd96f368265c4a`

## Live End-to-End Proof (signed actions, submitted through relayer)

All actions were PQC-signed with `@qorechain/qoresign` over the Arena message format and submitted as EVM txs by the funded relayer (`0xCB0d813c321d3F0BF510B7bDa6f67Ad3fEB6E4a5`).

| Step | Match | Tx | Block | Status | Gas used |
|---|---:|---|---:|---|---:|
| Create | 9 | `0x669bb863f90692c6fb717120fbc0364506ee818751557c962ac7b264dc495df2` | 10894600 | success | 1750000 |
| Join | 9 | `0x19a56205016fbc9637cd32c665005e25f591d6cb651bd9681b325d44f031eb36` | 10894781 | success | 2035400 |
| Fire (cell 5) | 9 | `0xa3620280499d6d5ba3601b666cffb4ff1269b94da8eed35724bfa6b63e69c6f0` | 10894782 | success | 1500000 |
| Reveal (hit) | 9 | `0x24a8b4d1569b774ca0e7a1b1126a2e3c5ab6727ef4400ccba7cb7715488ff70b` | 10894825 | success | 1750000 |

### Negative proof — tampered signature rejected on chain

A second `create` call used the **same stake, board root and keyed player** as the successful create, but **one byte (offset 10) of the 4627-byte ML-DSA-87 signature was flipped**. The contract called `pqcVerify`, got `false`, and reverted with `bad signature`.

| Tx | Block | Status | Gas used |
|---|---:|---|---:|
| `0xae4351fb8230dcf5f2bd5923453f61af2f23b03179cb6fef63549999c24e625c` | 10907476 | reverted (`0`) | 500000 |

Explorer: https://diana-explorer.qorechain.com/tx/0xae4351fb8230dcf5f2bd5923453f61af2f23b03179cb6fef63549999c24e625c

The valid create and this tampered create differ in exactly one signature byte; both send `0.000001 QOR` to the same contract. `nextMatchId` remained `10`, so the reverted call created no match.

### On-chain match 9 result

```json
{
  "match": "9",
  "creator": "0xCB0d813c321d3F0BF510B7bDa6f67Ad3fEB6E4a5",
  "joiner": "0xCd063d1392d2Df5e2BC86bA84Cea13dd53D82B7c",
  "stake": "1000000000000",
  "status": 2,
  "pending": false,
  "cell": "5",
  "lastAction": "1795847816",
  "creatorCredits": "2000000000000"
}
```

Status `2` = Finished. Creator won the 0.000001 QOR stake duel after a hit reveal on cell 5.

### Prior finished match (also on-chain)

```json
{
  "match": "7",
  "creator": "0xF87a727349a36f0F300aD7821e078Fb86F1C1ec9",
  "joiner": "0x921FA4CF2eF10DF14896813E695C61956fbDDb53",
  "stake": "1000000000000",
  "status": 2,
  "pending": false,
  "cell": "7",
  "lastAction": "1795843873",
  "creatorCredits": "2000000000000"
}
```

## Relayer / Window Proof

- Relayer window open tx: `F035A28F647EB53ADDEF20CB01DBF3D331D4FE66DBFDFB76F139E2261905449D`
- Reopen after exhaustion: `C4B25231668FC9D0FEF4355D3079BADE36A0A989E32B898A2EF7AC5808B4CBE8`
- Player2 PQC registration: `2619236A8D7E8879F7A360E42CCCFAAB64C50F264393E1A6DC4401EBAABAF34C`
- Player2 EVM window: `34D54A7C1983F140798DAFDBBABDE0C4A43B8ED1BA44DCAB97854A9EF74FB46D`
- Player2 funding (native bank send): `7EDDA3826B3258838CA517DC94409CD4F667DA1B5D1D74AE55935913993AFC76`

## Test Proof

Run locally:

```bash
export PATH="$PATH:$HOME/.foundry/bin"
npm test
npm run test:web
npm run typecheck
npm run build:web
```

Observed results:

- Foundry: **28 passed, 0 failed, 0 skipped**.
- Web action encoding tests: **`arenaActions tests ok`**.
- TypeScript typecheck: **pass**.
- Next.js production build: **pass**.

## Reproduction

1. Copy `.env.example` to `.env` and fill required secrets locally (never commit).
2. Install: `npm install && npm run forge-std`.
3. Run tests: `npm test && npm run test:web`.
4. Run web: `npm run dev`.
5. Before live txs, ensure relayer has open EVM window: `npm run relayer -- --open-window --arena 0xb21d35f85fece95d6995c19a24cd96f368265c4a`.
6. Use Lobby/Board/Result to load real match data; actions sign PQC payloads in-browser and submit through `/api/relayer`.
