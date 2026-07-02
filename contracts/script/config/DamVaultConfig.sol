// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {IVaultV2} from "vault-v2/interfaces/IVaultV2.sol";
import {WAD, MAX_PERFORMANCE_FEE, MAX_MANAGEMENT_FEE} from "vault-v2/libraries/ConstantsLib.sol";

/// @title DamVaultConfig
/// @notice Single source of DAM Phase 1 Vault V2 deployment parameters (values + validation only; no deployment logic).
/// @dev On-chain verified Base addresses are hardcoded constants. Roles are loaded from env at deploy time.
///      See contracts/docs/morpho-api-reference.md for fee/cap units (WAD) and abdicate semantics.
abstract contract DamVaultConfig is Script {
    // -------------------------------------------------------------------------
    // 1) Vault metadata
    // -------------------------------------------------------------------------

    /// @dev ERC-4626 share token name shown in wallets and explorers.
    string internal constant VAULT_NAME = "DAM Safe Yield USDC";

    /// @dev ERC-4626 share token symbol; must not contain "morpho" (product branding policy).
    string internal constant VAULT_SYMBOL = "damUSDC";

    // -------------------------------------------------------------------------
    // 2) Base mainnet infrastructure — on-chain verified via VerifyAddresses.s.sol + cast
    // -------------------------------------------------------------------------

    /// @dev Morpho Blue singleton on Base (chainId 8453). Cross-checked: adapter factory morpho() matches.
    address internal constant MORPHO = 0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb;

    /// @dev Canonical VaultV2Factory on Base. VerifyAddresses: bytecode + createVaultV2 selector present.
    address internal constant VAULT_V2_FACTORY = 0x4501125508079A99ebBebCE205DeC9593C2b5857;

    /// @dev MorphoMarketV1AdapterV2Factory on Base. cast: morpho()==MORPHO, adaptiveCurveIrm() has code.
    address internal constant ADAPTER_V2_FACTORY = 0x9a1B378C43BA535cDB89934230F0D3890c51C0EB;

    /// @dev Morpho adapter registry on Base. Live Vault V2 adapterRegistry() + isInRegistry(adapter) verified.
    address internal constant ADAPTER_REGISTRY = 0x5C2531Cbd2cf112Cf687da3Cd536708aDd7DB10a;

    /// @dev Circle native USDC on Base (6 decimals). VerifyAddresses: symbol/decimals + idToMarketParams loanToken.
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    /// @dev Coinbase wrapped BTC on Base (8 decimals). MARKET_ID_CBBTC collateralToken match verified.
    address internal constant CBBTC = 0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf;

    /// @dev Lido wstETH on Base (18 decimals). MARKET_ID_WSTETH collateralToken match verified.
    address internal constant WSTETH = 0xc1CBa3fCea344f92D9239c08C0568f6F2F0ee452;

    /// @dev USDC/cbBTC Adaptive Curve IRM market on Base. VerifyAddresses: idToMarketParams + market.lastUpdate > 0.
    bytes32 internal constant MARKET_ID_CBBTC =
        0x9103c3b4e834476c9a62ea009ba2c884ee42e94e6e314a26f04d312434191836;

    /// @dev USDC/wstETH Adaptive Curve IRM market on Base. VerifyAddresses: idToMarketParams + oracle feeds checked.
    bytes32 internal constant MARKET_ID_WSTETH =
        0xa066f3893b780833699043f824e5bb88b8df039886f524f62b9a1ac83cb7f1f0;

    // -------------------------------------------------------------------------
    // 3) Fees — WAD unit (1e18 = 100%). See morpho-api-reference.md §5.1; ceiling from ConstantsLib.sol.
    // -------------------------------------------------------------------------

    /// @dev 10% performance fee on accrued interest (WAD). Product default; below Morpho MAX_PERFORMANCE_FEE.
    uint256 internal constant PERFORMANCE_FEE = 0.1e18;

    /// @dev Zero management fee for Phase 1 public vault (no AUM drag; fee-on-yield only).
    uint256 internal constant MANAGEMENT_FEE = 0;

    // MAX_PERFORMANCE_FEE imported from vault-v2/libraries/ConstantsLib.sol:10 (= 0.5e18, 50% hard cap).

    uint256 private constant _COMPILE_CHECK_PERF_FEE = MAX_PERFORMANCE_FEE - PERFORMANCE_FEE;
    uint256 private constant _COMPILE_CHECK_MGMT_FEE = MAX_MANAGEMENT_FEE - MANAGEMENT_FEE;

    // -------------------------------------------------------------------------
    // 4) Seed deposit — inflation protection (VaultV2 virtualShares). Keep tiny; never 1e12 (1M USDC).
    // -------------------------------------------------------------------------

    /// @dev 50 USDC at 6 decimals. Enough to initialize shares; virtualShares is the primary inflation defense.
    uint256 internal constant SEED_DEPOSIT = 50_000000;

    /// @dev Minimum seed: 1 USDC. Below this, share initialization is too coarse for USDC granularity.
    uint256 internal constant MIN_SEED_DEPOSIT = 1e6;

    /// @dev Maximum seed: 1_000 USDC. Product guardrail — rejects vault-v2-deployment-style 1e12 dead deposits.
    uint256 internal constant MAX_SEED_DEPOSIT = 1e9;

    // -------------------------------------------------------------------------
    // 5) Market caps — conservative launch limits (absolute cap = max USDC supplied per Morpho market)
    // -------------------------------------------------------------------------

    /// @dev Max USDC allocated to cbBTC market (500_000 USDC, 6 decimals). Start low; raise via timelocked increaseAbsoluteCap.
    uint128 internal constant CAP_CBBTC_ABSOLUTE = 500_000000000;

    /// @dev Max USDC allocated to wstETH market (250_000 USDC, 6 decimals). Lower than cbBTC at launch (oracle/LST risk budget).
    uint128 internal constant CAP_WSTETH_ABSOLUTE = 250_000000000;

    /// @dev Relative cap 100% WAD — binding constraint is absolute cap, not relative (morpho-api-reference.md §5.2).
    uint256 internal constant RELATIVE_CAP = WAD;

    // Cap increases are timelocked (increaseAbsoluteCap); decreases are immediate (decreaseAbsoluteCap).
    // Start conservative and raise caps as the vault earns trust and liquidity depth improves.

    // -------------------------------------------------------------------------
    // 6) Timelocks — 3 days (259_200 s). Matches vault-v2-deployment README listing guidance.
    // -------------------------------------------------------------------------

    uint256 internal constant VAULT_TIMELOCK = 259_200;
    uint256 internal constant ADAPTER_TIMELOCK = 259_200;

    // -------------------------------------------------------------------------
    // 7) Phase 1 non-custodial abdication policy (vault only — fee/ops selectors stay callable)
    // -------------------------------------------------------------------------

    /// @dev NO gate, NO backdoor. RWA/KYC is Phase 3 in a separate legal entity and separate vault.
    ///      This vault permanently abdicates registry + all four gates so no admin can enable access control later.
    ///      Do NOT abdicate fee, cap, allocator, or timelock selectors needed for ongoing curation.
    ///      IVaultV2 gate/registry setters: vault-v2/src/interfaces/IVaultV2.sol:69–73
    ///      abdicate(bytes4): IVaultV2.sol:78, VaultV2.sol:467–469
    uint256 internal constant VAULT_ABDICATION_COUNT = 5;

    function vaultAbdicationSelectors() internal pure returns (bytes4[5] memory selectors) {
        selectors[0] = IVaultV2.setAdapterRegistry.selector;
        selectors[1] = IVaultV2.setReceiveSharesGate.selector;
        selectors[2] = IVaultV2.setSendSharesGate.selector;
        selectors[3] = IVaultV2.setReceiveAssetsGate.selector;
        selectors[4] = IVaultV2.setSendAssetsGate.selector;
    }

    // -------------------------------------------------------------------------
    // Approved markets allowlist — deploy script must revert on any other market id
    // -------------------------------------------------------------------------

    function approvedMarketIds() internal pure returns (bytes32[2] memory ids) {
        ids[0] = MARKET_ID_CBBTC;
        ids[1] = MARKET_ID_WSTETH;
    }

    function requireApprovedMarketId(bytes32 marketId) internal pure {
        bytes32[2] memory ids = approvedMarketIds();
        for (uint256 i = 0; i < ids.length; i++) {
            if (marketId == ids[i]) return;
        }
        revert("FAIL: market ID not in approvedMarketIds allowlist");
    }

    // -------------------------------------------------------------------------
    // 8) Roles — loaded from env (multisig / institutional addresses; never hardcoded)
    // -------------------------------------------------------------------------

    struct Config {
        address owner;
        address curator;
        address allocator;
        address sentinel;
        address feeRecipient;
        address asset;
        address vaultV2Factory;
        address morphoMarketAdapterFactory;
        address adapterRegistry;
        address morpho;
        bytes32 marketIdCbbtc;
        bytes32 marketIdWsteth;
        address collateralCbbtc;
        address collateralWsteth;
        uint128 marketCapCbbtc;
        uint128 marketCapWsteth;
        uint128 collateralCapCbbtc;
        uint128 collateralCapWsteth;
        uint256 performanceFee;
        uint256 managementFee;
        uint256 seedDeposit;
        uint256 vaultTimelockDuration;
        uint256 adapterTimelockDuration;
        string vaultName;
        string vaultSymbol;
    }

    function loadOwner() internal view returns (address) {
        return vm.envAddress("OWNER");
    }

    function loadCurator() internal view returns (address) {
        address owner = loadOwner();
        return vm.envOr("CURATOR", owner);
    }

    function loadAllocator() internal view returns (address) {
        address owner = loadOwner();
        return vm.envOr("ALLOCATOR", owner);
    }

    function loadSentinel() internal view returns (address) {
        return vm.envOr("SENTINEL", address(0));
    }

    function loadFeeRecipient() internal view returns (address) {
        return vm.envAddress("FEE_RECIPIENT");
    }

    function load() internal view returns (Config memory config) {
        config.owner = loadOwner();
        config.curator = loadCurator();
        config.allocator = loadAllocator();
        config.sentinel = loadSentinel();
        config.feeRecipient = loadFeeRecipient();

        config.asset = USDC;
        config.vaultV2Factory = VAULT_V2_FACTORY;
        config.morphoMarketAdapterFactory = ADAPTER_V2_FACTORY;
        config.adapterRegistry = ADAPTER_REGISTRY;
        config.morpho = MORPHO;

        config.marketIdCbbtc = MARKET_ID_CBBTC;
        config.marketIdWsteth = MARKET_ID_WSTETH;
        config.collateralCbbtc = CBBTC;
        config.collateralWsteth = WSTETH;

        config.marketCapCbbtc = CAP_CBBTC_ABSOLUTE;
        config.marketCapWsteth = CAP_WSTETH_ABSOLUTE;
        config.collateralCapCbbtc = CAP_CBBTC_ABSOLUTE;
        config.collateralCapWsteth = CAP_WSTETH_ABSOLUTE;

        config.performanceFee = PERFORMANCE_FEE;
        config.managementFee = MANAGEMENT_FEE;
        config.seedDeposit = SEED_DEPOSIT;

        config.vaultTimelockDuration = VAULT_TIMELOCK;
        config.adapterTimelockDuration = ADAPTER_TIMELOCK;

        config.vaultName = VAULT_NAME;
        config.vaultSymbol = VAULT_SYMBOL;
    }

    // -------------------------------------------------------------------------
    // 9) validate() — revert with explicit FAIL messages before any deploy action
    // -------------------------------------------------------------------------

    function validate(Config memory config) internal pure {
        require(config.owner != address(0), "FAIL: OWNER required");
        require(config.curator != address(0), "FAIL: CURATOR required");
        require(config.allocator != address(0), "FAIL: ALLOCATOR required");
        require(config.feeRecipient != address(0), "FAIL: FEE_RECIPIENT required");

        require(config.asset == USDC, "FAIL: asset must be verified USDC constant");
        require(config.vaultV2Factory == VAULT_V2_FACTORY, "FAIL: VAULT_V2_FACTORY constant mismatch");
        require(config.morphoMarketAdapterFactory == ADAPTER_V2_FACTORY, "FAIL: ADAPTER_V2_FACTORY constant mismatch");
        require(config.adapterRegistry == ADAPTER_REGISTRY, "FAIL: ADAPTER_REGISTRY constant mismatch");
        require(config.morpho == MORPHO, "FAIL: MORPHO constant mismatch");

        require(config.marketIdCbbtc == MARKET_ID_CBBTC, "FAIL: MARKET_ID_CBBTC constant mismatch");
        require(config.marketIdWsteth == MARKET_ID_WSTETH, "FAIL: MARKET_ID_WSTETH constant mismatch");
        requireApprovedMarketId(config.marketIdCbbtc);
        requireApprovedMarketId(config.marketIdWsteth);

        bytes32[2] memory allowlist = approvedMarketIds();
        require(allowlist.length == 2, "FAIL: approvedMarketIds must contain exactly 2 markets");

        require(config.collateralCbbtc == CBBTC, "FAIL: CBBTC collateral constant mismatch");
        require(config.collateralWsteth == WSTETH, "FAIL: WSTETH collateral constant mismatch");

        require(config.marketCapCbbtc == CAP_CBBTC_ABSOLUTE, "FAIL: CAP_CBBTC_ABSOLUTE mismatch");
        require(config.marketCapWsteth == CAP_WSTETH_ABSOLUTE, "FAIL: CAP_WSTETH_ABSOLUTE mismatch");
        require(config.marketCapCbbtc > config.seedDeposit, "FAIL: CAP_CBBTC must exceed SEED_DEPOSIT");
        require(config.marketCapWsteth > config.seedDeposit, "FAIL: CAP_WSTETH must exceed SEED_DEPOSIT");

        require(config.performanceFee <= MAX_PERFORMANCE_FEE, "FAIL: PERFORMANCE_FEE exceeds MAX_PERFORMANCE_FEE");
        require(config.managementFee == 0, "FAIL: MANAGEMENT_FEE must be zero for Phase 1");
        require(config.managementFee <= MAX_MANAGEMENT_FEE, "FAIL: MANAGEMENT_FEE exceeds MAX_MANAGEMENT_FEE");

        require(config.seedDeposit >= MIN_SEED_DEPOSIT, "FAIL: SEED_DEPOSIT below MIN_SEED_DEPOSIT (1 USDC)");
        require(config.seedDeposit <= MAX_SEED_DEPOSIT, "FAIL: SEED_DEPOSIT above MAX_SEED_DEPOSIT (1000 USDC)");
        require(config.seedDeposit != 1e12, "FAIL: SEED_DEPOSIT must not be 1e12 (1M USDC dead-deposit anti-pattern)");

        require(config.vaultTimelockDuration == VAULT_TIMELOCK, "FAIL: VAULT_TIMELOCK mismatch");
        require(config.adapterTimelockDuration == ADAPTER_TIMELOCK, "FAIL: ADAPTER_TIMELOCK mismatch");
        require(RELATIVE_CAP == WAD, "FAIL: RELATIVE_CAP must be 1e18 WAD");

        bytes memory nameBytes = bytes(config.vaultName);
        bytes memory symbolBytes = bytes(config.vaultSymbol);
        require(keccak256(nameBytes) == keccak256(bytes(VAULT_NAME)), "FAIL: vault name mismatch");
        require(keccak256(symbolBytes) == keccak256(bytes(VAULT_SYMBOL)), "FAIL: vault symbol mismatch");
        require(!_containsMorpho(nameBytes), "FAIL: vault name must not contain morpho");
        require(!_containsMorpho(symbolBytes), "FAIL: vault symbol must not contain morpho");
    }

    function _containsMorpho(bytes memory s) private pure returns (bool) {
        bytes memory needle = "morpho";
        if (s.length < needle.length) return false;
        for (uint256 i = 0; i <= s.length - needle.length; i++) {
            bool matchAll = true;
            for (uint256 j = 0; j < needle.length; j++) {
                uint8 c = uint8(s[i + j]);
                uint8 n = uint8(needle[j]);
                if (c >= 65 && c <= 90) c += 32;
                if (c != n) {
                    matchAll = false;
                    break;
                }
            }
            if (matchAll) return true;
        }
        return false;
    }
}
