# QoreArena — Judge Demo

No wallet, private key or `.env` is needed to verify the app. Every screen below reads live state from the Arena contract on QoreChain Diana (chain 9800).

## 1. Open the live app

Live deployment: **https://qore-arena.vercel.app**. Three screens:

- `/` — lobby: live match count, open seats, in-progress matches, **Refresh** button.
- `/board?id=9` — 16-cell board for a finished match, with fired cells and on-chain state.
- `/guided` — **guided reenactment of match 9**: the judge picks secret squares and fires on a 16-cell board, exactly like the live game. Every square is locked to the recorded match, including the committed secrets (recovered from the on-chain Merkle roots). No new transaction is sent; tx hashes and results come from the real transactions decoded on chain.
- `/result?id=9` — winner, payout and settlement from chain events.

If the app is down, run it locally instead:

```bash
git clone https://github.com/orjinameh/qoreArena.git
cd qoreArena
npm install
npm run dev
```

Then open `http://localhost:3000`. Read-only views work without `.env`.

## 2. What to check on chain

- Lobby shows **10 matches, 7 open to join, 1 in progress** — all read from `nextMatchId` and `matches()`.
- Click **Refresh** — values reload from `https://evm-testnet.qore.host`.
- `/board?id=6` — active match awaiting reveal.
- `/result?id=9` — match 9 is finished; creator `0xCB0d…E4a5` won, credits `2000000000000` wei.
- Contract: `https://diana-explorer.qorechain.com/address/0xb21d35f85fece95d6995c19a24cd96f368265c4a`

## 3. Proof of the signed flow

`submission/PROOF.md` has the four successful match-9 transactions (create, join, fire, reveal), one tampered-signature transaction that reverted with `bad signature` (`0xae4351fb8230dcf5f2bd5923453f61af2f23b03179cb6fef63549999c24e625c`), and the window/registration hashes. Open any hash on:

`https://diana-explorer.qorechain.com/tx/<hash>`

Full reproduction commands and test results are in `README.md` and `submission/PROOF.md`.

## 4. Live moves

The **Make your move** panel is a developer/demo tool, not the intended player wallet flow. It signs PQC actions in-browser, so it needs a game key whose ML-DSA-87 key is registered and whose relayer has an open scoped EVM window; that is why it asks you to paste a key and recovery code. Keys never leave browser memory. Judges are not expected to supply secrets — use the read-only screens and the narrated demo video, which covers create → join → fire → reveal end to end. A production player flow would use a wallet adapter instead of raw key entry.

## 5. Supporting material

- Cover: `submission/cover.png`
- Demo video: https://youtu.be/brUpifVTpDc (~51 s, narrated: create → join → fire → reveal). At ~0:45 it shows the settlement record with reveal tx `0x24a8b4d1569b774ca0e7a1b1126a2e3c5ab6727ef4400ccba7cb7715488ff70b`, matching `PROOF.md`.
- AI usage: `AI_USAGE.md`
