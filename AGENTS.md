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