- The repo starts with only README.md. Scaffold with the official QoreChain tools
  (create-qorechain-rollup or create-qorechain-dapp), then record the real
  install/test/build commands here.
# Project rules
- Stack: Next.js (App Router), TypeScript, Tailwind, shadcn/ui.
- Chain work: QoreChain testnet (qorechain-diana, EVM chain id 9800).
  Use @qorechain/sdk and @qorechain/evm. Write precompile addresses in lowercase in Solidity.
- Never fake data. Show real chain data or an empty/offline state.
- One screen per request. Include empty, loading and error states.
- Design: 2 brand colors, one font pair, 8px spacing scale, no gradients, no emoji.
- Keep each response under ~300 lines. Edit files in small steps.
- Add a test for every contract function. Never commit secrets or mnemonics.
## QoreChain precompile facts (from docs.qorechain.io)
- pqcVerify at 0x0000000000000000000000000000000000000a01:
  pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool).
  ML-DSA-87: pubkey 2592 bytes, signature 4627 bytes. Message is raw bytes,
  not hashed, no context argument. About 85-90k gas per verify.
- pqcKeyStatus at 0x0000000000000000000000000000000000000a02:
  pqcKeyStatus(address) view returns (bool registered, uint8 algorithmId,
  bytes pubkey, bool possessionProven). Require registered && algorithmId == 1
  && possessionProven. Accept both 3- and 4-value returns.
- An inactive precompile returns success with EMPTY data. Always check the
  return data length and revert (fail closed).
- Reported quirks: reverts on non-canonical ABI input; returns false for an empty message.
- QoreX signs "qorechain-msg-v1|<chainId>|" + data. Verify over those exact
  bytes, chainId "qorechain-diana".
- An EVM tx needs a registered ML-DSA key and an open EVM window. Deploy
  BEFORE opening a scoped window, because scoped windows refuse contract creation.
- Testnet only (qorechain-diana, chain 9800). Write addresses in lowercase.
## Foundry scaffold commands (verified)
- Prereq: Foundry via `curl -L https://foundry.paradigm.xyz | bash` then `foundryup`; in this environment add `export PATH="$PATH:$HOME/.foundry/bin"`.
- Install: `npm install` then `npm run forge-std` (installs `lib/forge-std`).
- Test: `npm test` / `forge test`; one test: `forge test --match-test test_Increment` (or `--match-path test/Counter.t.sol`).
- Build: `npm run build` / `npm run build:web` (Next.js, used by Vercel). Contracts: `npm run build:contracts` / `forge build` (needs Foundry). Typecheck: `npm run typecheck`.
- `out/`, `cache/`, `lib/forge-std/`, `node_modules/` and `.env` are generated/local; never commit `.env` (it starts with a placeholder key).