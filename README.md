# DAM — Phase 1

Morpho **Vault V2** curator vault on Base · zero custom money-path code · security-first.

Three isolated layers: **on-chain** (Morpho + deployment scripts) · **indexer** (loyalty points) · **web** (UI + geo-block). If the indexer or frontend goes down, depositor funds remain in the Morpho vault.

## Repository layout

```
dam/
├── contracts/     Foundry — DeployVault, VerifyAddresses, PositionReader, fork tests
├── indexer/       TypeScript worker — vault transfer events → points
├── supabase/      Postgres schema migrations
└── web/           Next.js 14 — vault UI, API, US/KR geo-block
```

## Quick start

### 1. Contracts

```bash
cd contracts
cp .env.example .env   # fill addresses from on-chain verification only
forge build
forge test --match-contract VaultForkTest -vv
```

Preflight (Base fork, read-only):

```bash
source .env
forge script script/VerifyAddresses.s.sol --rpc-url "$BASE_RPC_URL" -vv
```

Deploy (keystore — no plain private key):

```bash
cast wallet import dam-deployer --interactive
forge script script/DeployVault.s.sol:DeployVault \
  --rpc-url "$BASE_RPC_URL" \
  --account dam-deployer \
  --sender "$DEPLOYER_ADDRESS" \
  --broadcast -vvvv
```

Post-deploy A-plan verification (read-only, on-chain asserts):

```bash
source .env
VAULT_ADDRESS=0xYourVaultAddress \
DEPLOYER_ADDRESS=0xYourDeployerEoa \
forge script script/CheckAbdication.s.sol --rpc-url "$BASE_RPC_URL" -vvv
```

Fork rehearsal (local Anvil):

```bash
VAULT_ADDRESS=0x3016B0AfBe2a9701C2374D50212efd74d3ac4e38 \
DEPLOYER_ADDRESS=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 \
forge script script/CheckAbdication.s.sol --rpc-url http://127.0.0.1:8545 -vvv
```

See [contracts/docs/morpho-api-reference.md](contracts/docs/morpho-api-reference.md) and [contracts/docs/PRE_DEPLOY_CHECKLIST.md](contracts/docs/PRE_DEPLOY_CHECKLIST.md).

### 2. Indexer

```bash
cd indexer && npm i
cp .env.example .env   # BASE_RPC_URL, VAULT_ADDRESS, BACKFILL_FROM_BLOCK, Supabase
npm run backfill       # once — full Deposit/Withdraw replay for existing holders
npm run watch          # poll new events (cron)
npm run accrue         # hourly points + vesting (cron)
```

See [indexer/docs/POINTS_BACKFILL.md](indexer/docs/POINTS_BACKFILL.md) for backfill policy.

### 3. Web

```bash
cd web && npm i
cp .env.example .env.local   # NEXT_PUBLIC_VAULT_ADDRESS, NEXT_PUBLIC_BASE_RPC_URL, WalletConnect project ID
npm run dev
```

Glass Vault dashboard (`/`) reads vault state on-chain via wagmi — allocations, oracle health, A-plan abdication proof.

```bash
# .env.local example (fork rehearsal)
NEXT_PUBLIC_BASE_RPC_URL=http://127.0.0.1:8545
NEXT_PUBLIC_VAULT_ADDRESS=0xYourVault
NEXT_PUBLIC_ADAPTER_ADDRESS=0xYourAdapter   # optional; falls back to vault.adapters(0)
```

## Security rules (`.cursorrules`)

1. Never fill Morpho addresses / market IDs from memory — verify on-chain
2. Never claim tests pass without raw output
3. Never modify `vault-v2` core
4. Never abdicate gate configuration (RWA/KYC reserved)
5. Cite signatures only from installed `lib/` source

## Phase 1 DoD status

| Item | Status |
|------|--------|
| `.cursorrules` + source-derived `morpho-api-reference.md` | Done |
| `VerifyAddresses` (needs `.env` addresses) | Script ready |
| `DeployVault` + 10% perf fee + deployer handoff | Done |
| `Vault.fork.t.sol` Base fork green (8/8) | Verified locally |
| Glass vault read + deposit UI + geo-block | Scaffolded |
| Indexer + Supabase schema | Scaffolded |
| Keystore deploy flow documented | Done |

**Out of scope (Phase 2+):** tranches, PT/YT, RWA, sub-vaults, cross-chain.

## Existing work

An earlier iteration lives at `~/dam-vault` (contracts-only). This repo is the full Phase 1 monorepo per spec.
