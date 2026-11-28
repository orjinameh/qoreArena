# Arena audit fixes

## 1. Firing and defending roles did not alternate

Finding: after a miss, `turn` was returned to the firing player. The creator always fired and the joiner always defended; the joiner could never attack the creator's board.

Fix: on a miss, the revealing defender becomes the next firing player.

Tests: `testRolesAlternateAfterReveal`, `testRevealMissPassesTurn`

## 2. Merkle root allowed multiple answers per cell

Finding: the root was accepted without depth, cell-count, or leaf-position constraints, so a committer could include both outcomes for one cell and always reveal a miss.

Fix: boards are a fixed-depth 16-cell tree; leaf `cell` is bound by `keccak256(matchId, cell, hit, defender)` and the proof path is derived from the cell index. `fire` and `reveal` reject out-of-range cells, and `reveal` requires exactly `BOARD_DEPTH` proof nodes.

Tests: `testWrongMerkleProofReverts`, `testWrongProofLengthReverts`, `testCellOutOfRangeReverts`

## 3. Push payouts could strand funds and added reentrancy surface

Finding: `_settle` pushed ETH with `call`. A winner that could not receive ETH reverted settlement, rolled back `Finished`, and left stakes stuck. The external call also allowed re-entry into unrelated matches.

Fix: settlement credits `credits[winner]` only. `withdraw()` zeroes the caller's credit before sending ETH, using checks-effects-interactions.

Tests: `testSettlementCreditsRejectingWinner`, `testRevealHitPaysFiringPlayer`, `testClaimTimeoutWaiting`, `testClaimTimeoutActive`, `testWithdrawRequiresCredits`

## 4. Signatures and msg.sender were trusted in the wrong places

Finding: signed bytes omitted the contract address, player, and action parameters. A signature could be portable to another contract/player or reused with different params. Nonces were global per address, and key lookup used `msg.sender` instead of the signed player.

Fix: signed bytes now include chain id, `address(this)`, match id, player, action, ABI-encoded params, and nonce. Nonces are per match and per player. Every player action takes an explicit `address player`; `pqcKeyStatus` and the signature check use that address, and match roles/events use it too.

Tests: `testSignatureBindsContractPlayerAndChain`, `testSignatureBindsParams`, `testNoncesArePerMatchAndPlayer`, `testExplicitPlayerKeyLookupWithRelayer`, `testReplayedNonceReverts`

## 5. The same key could be registered to both players

Finding: `join` only compared EVM addresses, so one key controlled from two addresses could play both sides.

Fix: `join` rejects a joiner whose registered pubkey hash equals the creator's.

Test: `testJoinRejectsDuplicatePubkeyHash`

## Known limitation

Ship count is not verified on chain. The contract sees only a `bytes32` root, not the full board. Fixed depth, index-bound leaves, and exact proof length guarantee one leaf position per cell, but they cannot prove that the committer put exactly one `hit` leaf in the tree. Off-chain board generation must enforce one ship per board.
