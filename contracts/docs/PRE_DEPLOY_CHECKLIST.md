# Pre-deploy checklist

Complete every item before broadcasting `DeployVault.s.sol` to Base mainnet.

## Security gate

- [ ] `contracts/docs/morpho-api-reference.md` matches installed `lib/vault-v2` commit (`docs_vaultv2_commit.txt`)
- [ ] All addresses in `.env` verified on-chain (not copied from chat/docs without re-check)
- [ ] `forge script script/VerifyAddresses.s.sol --rpc-url $BASE_RPC_URL -vv` passes on Base fork
- [ ] `forge test --match-contract VaultForkTest -vv` passes with raw output saved
- [ ] Deployer uses `cast wallet import dam-deployer --interactive` (no plain `PRIVATE_KEY` in `.env`)
- [ ] Production `OWNER`, `CURATOR`, `FEE_RECIPIENT` are multisig / hardware wallet addresses

## Configuration

- [ ] `PERF_FEE` = `0.1e18` (10% WAD) and `<= MAX_PERFORMANCE_FEE`
- [ ] `SEED_DEPOSIT` is a small amount (tens of USDC; `DamVaultConfig.validate` enforces cap)
- [ ] `MARKET_ID_*` match cbBTC/USDC and wstETH/USDC on Morpho Blue Base
- [ ] Market caps exceed seed deposit but reflect risk appetite
- [ ] `VAULT_TIMELOCK_DURATION >= 259200` (3 days) before external deposits at scale
- [ ] Gate functions are **not** abdicated (reserved for future RWA/KYC)

## Post-deploy asserts

- [ ] `CheckAbdication.s.sol` passes (12/12): `VAULT_ADDRESS=0x... DEPLOYER_ADDRESS=0x... forge script script/CheckAbdication.s.sol --rpc-url $BASE_RPC_URL -vvv`
- [ ] `performanceFee()` on-chain equals configured WAD value
- [ ] Deployer is not `owner`, `curator`, or `isAllocator`
- [ ] `./deployments/dam-base.json` written and matches on-chain state
- [ ] External audit / bug bounty scheduled (Phase 1 DoD)
