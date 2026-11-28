# QoreArena — Demo Video Script (60–90s)

## Goal

Show judges that QoreArena is a real, playable on-chain game on QoreChain Diana, not a mockup.

## Recording Setup

1. `npm run dev`
2. Open `http://localhost:3000`
3. Have relayer window open before any live action.
4. Use a screen recorder at 1440x900 or 16:9. Keep cursor visible.

## Shot List

### 0:00–0:08 — Hook (Lobby)

- **Screen**: Lobby hero + match cards.
- **Voiceover**: “QoreArena is a two-player on-chain duel on QoreChain Diana. Each player hides a secret square, takes shots, and the first hit wins the pot.”
- **Action**: Slow scroll over hero and live match cards.

### 0:08–0:20 — Real Data

- **Screen**: Match cards / stats.
- **Voiceover**: “These aren’t mockups. Match status, stake, players, and turn are read directly from the Arena contract on chain 9800.”
- **Action**: Hover/click a match card’s Play button.

### 0:20–0:35 — Board

- **Screen**: `/board?id=9`
- **Voiceover**: “The board shows the 16-square duel. Players fire at a square, and the defender reveals whether it was a hit. Every action is PQC-signed before it’s submitted.”
- **Action**: Scroll to board grid and action panel.

### 0:35–0:50 — Result / Proof

- **Screen**: `/result?id=9`
- **Voiceover**: “Match 9 finished on-chain. You can see the winner, payout, and settlement record from the contract and Finished event.”
- **Action**: Highlight winner and settlement record.

### 0:50–1:10 — Trust Close

- **Screen**: `submission/PROOF.md` or tx list briefly.
- **Voiceover**: “We proved the full flow live: create, join, fire, reveal — all signed with ML-DSA-87 and submitted through a relayer with an open EVM window. Tests pass, build passes, and the repo includes reproduction steps.”
- **Action**: Show tx hashes, end on Lobby.

## On-screen Captions

- “Real chain data — QoreChain Diana (9800)”
- “PQC-signed actions (ML-DSA-87)”
- “Create → Join → Fire → Reveal”
- “Match #9 settled on-chain”

## Backup if Live Tx Not Possible

Use existing finished match #9/#7, show tx hashes from `submission/PROOF.md`, and explain relayer window requirement before live submission. Never fake a transaction.
