# QoreArena — X / Social Posts

## Launch / Submission Post (short)

We built QoreArena for QoreChain Before QDay: a two-player on-chain duel where you hide a secret square, fire shots, and prove reveals with PQC-signed actions.

Live on Diana testnet (9800). Real chain data only. Real create/join/fire/reveal txs. No fake state.

Arena: `0xb21d35f85fece95d6995c19a24cd96f368265c4a`
Proof match #9 finished on-chain: create `0x669b...5df2`, join `0x19a5...eb36`, fire `0xa362...c6f0`, reveal `0x24a8...f70b`.

#QoreChain #BuildBeforeQDay #PQC #Web3Gaming

## Technical Thread

1/ QoreArena is a hidden-target duel on QoreChain Diana (9800). Two players stake QOR, commit a secret cell (0-15), take turns firing, and the defender reveals hit/miss with a Merkle proof.

2/ Every player action is signed over exact Arena message bytes: `qorechain-msg-v1|qorechain-diana|arena|` + ABI-encoded chain/contract/match/player/action/params/nonce. Signatures are ML-DSA-87 via `@qorechain/qoresign`.

3/ The contract verifies keys through QoreChain PQC precompiles (`pqcVerify`, `pqcKeyStatus`) and rejects inactive/empty precompile responses. Proofs are bit-indexed Merkle paths, depth 4, 16 cells.

4/ We added a relayer path for submitting signed actions from a funded account with an open EVM window. The UI signs in-browser (keys stay in memory), posts to `/api/relayer`, and shows real tx status.

5/ Live proof on testnet: Match 9 went create → join → fire(cell 5) → reveal(hit) and settled Finished on-chain. Full txs, screenshots, demo video, and tests in `submission/`.

#QoreChain #QDay #PostQuantum #EVM #Foundry #Nextjs

## Demo Caption

QoreArena demo: load real on-chain matches, open a match board, and inspect settled results. Behind the UI, every move is PQC-signed and verified by the Arena contract on QoreChain Diana.
