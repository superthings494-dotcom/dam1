// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "openzeppelin-contracts/contracts/token/ERC20/IERC20.sol";

import {IVaultV2} from "vault-v2/interfaces/IVaultV2.sol";
import {VaultV2} from "vault-v2/VaultV2.sol";
import {VaultV2Factory} from "vault-v2/VaultV2Factory.sol";
import {IMorphoMarketV1AdapterV2} from "vault-v2/adapters/interfaces/IMorphoMarketV1AdapterV2.sol";
import {IMorphoMarketV1AdapterV2Factory} from "vault-v2/adapters/interfaces/IMorphoMarketV1AdapterV2Factory.sol";
import {IMorpho, MarketParams, Id} from "morpho-blue/src/interfaces/IMorpho.sol";
import {MarketParamsLib} from "morpho-blue/src/libraries/MarketParamsLib.sol";

import {AddressPreflight} from "./AddressPreflight.sol";

/// @title DeployVault
/// @notice Phase 1 A-plan deployment: fully non-custodial Vault V2 on Base (registry + 4 gates permanently abdicated).
/// @dev submit → execute = call target with identical calldata when timelock[selector]==0 (morpho-api-reference.md §4).
///      Uses increaseTimelock (IVaultV2.sol:76), not setTimelock. Sentinel via setIsSentinel (IVaultV2.sol:59).
contract DeployVault is Script, AddressPreflight {
    struct DeploymentResult {
        address vault;
        address adapter;
    }

    function run() external returns (address vault) {
        require(block.chainid == 8453, "FAIL: deploy only on Base mainnet fork (chainid 8453)");

        Config memory config = load();
        runPreflightChecks();
        validate(config);

        address deployer = msg.sender;
        vm.startBroadcast(deployer);
        DeploymentResult memory result = _deploy(config, deployer, false);
        _writeDeploymentJson(result.vault, result.adapter, config);
        vm.stopBroadcast();

        return result.vault;
    }

    function deployForTest(Config memory config, address deployer) external returns (DeploymentResult memory) {
        require(block.chainid == 8453, "FAIL: deployForTest requires Base fork");
        runPreflightChecks();
        validate(config);
        return _deploy(config, deployer, true);
    }

    /// @param prankDeployer When true (fork tests), impersonate deployer. When false (broadcast), broadcaster is deployer.
    function _deploy(Config memory config, address deployer, bool prankDeployer)
        internal
        returns (DeploymentResult memory result)
    {
        // --- 1. Vault ---
        bytes32 salt = keccak256(abi.encodePacked("DAM", block.chainid, deployer, config.asset));
        VaultV2 vault = VaultV2(VaultV2Factory(config.vaultV2Factory).createVaultV2(deployer, config.asset, salt));
        console2.log("[1] VaultV2:", address(vault));

        if (prankDeployer) vm.startPrank(deployer);

        // --- 2. Metadata (owner-only, IVaultV2.sol:60–61) ---
        vault.setName(config.vaultName);
        vault.setSymbol(config.vaultSymbol);
        console2.log("[2] name/symbol set");

        // --- 3. Temporary curator for timelocked setup (owner-only setCurator, IVaultV2.sol:58) ---
        vault.setCurator(deployer);
        console2.log("[3] temporary curator = deployer");

        // --- 4. Adapter ---
        address adapter = IMorphoMarketV1AdapterV2Factory(config.morphoMarketAdapterFactory)
            .createMorphoMarketV1AdapterV2(address(vault));
        require(
            IMorphoMarketV1AdapterV2Factory(config.morphoMarketAdapterFactory).isMorphoMarketV1AdapterV2(adapter),
            "FAIL: adapter not recognized by factory"
        );
        console2.log("[4] Adapter:", adapter);

        // --- 5. Core vault configuration (curator submit → execute, timelock 0 at deploy) ---
        _submitAndExecute(vault, abi.encodeCall(vault.setAdapterRegistry, (config.adapterRegistry)));
        _submitAndExecute(vault, abi.encodeCall(vault.addAdapter, (adapter)));

        // Adapter-level cap (shared across all markets on this adapter). morpho-api-reference.md §2.4.
        uint128 adapterAbsoluteCap = config.marketCapCbbtc + config.marketCapWsteth;
        bytes memory adapterIdData = abi.encode("this", adapter);
        _submitAndExecute(vault, abi.encodeCall(vault.increaseAbsoluteCap, (adapterIdData, adapterAbsoluteCap)));
        _submitAndExecute(vault, abi.encodeCall(vault.increaseRelativeCap, (adapterIdData, RELATIVE_CAP)));

        _configureApprovedMarketCaps(vault, adapter, config, config.marketIdCbbtc);
        _configureApprovedMarketCaps(vault, adapter, config, config.marketIdWsteth);

        // Deployer: temporary allocator for seed + liquidity (step 6–7). Final ALLOCATOR also enabled.
        _submitAndExecute(vault, abi.encodeCall(vault.setIsAllocator, (deployer, true)));
        if (config.allocator != deployer) {
            _submitAndExecute(vault, abi.encodeCall(vault.setIsAllocator, (config.allocator, true)));
        }

        _submitAndExecute(vault, abi.encodeCall(vault.setPerformanceFeeRecipient, (config.feeRecipient)));
        _submitAndExecute(vault, abi.encodeCall(vault.setPerformanceFee, (config.performanceFee)));
        _submitAndExecute(vault, abi.encodeCall(vault.setManagementFee, (config.managementFee)));
        console2.log("[5] registry, adapter, caps, allocator, fees configured");

        // --- 6. Vault seed (inflation protection; complements virtualShares) ---
        _executeVaultSeedDeposit(deployer, vault, config.asset, config.seedDeposit);
        console2.log("[6] seed deposit:", config.seedDeposit);

        // --- 7. Liquidity adapter: cbBTC/USDC (deeper market). Allocator-only, no submit (IVaultV2.sol:93) ---
        MarketParams memory cbbtcMarket = IMorpho(config.morpho).idToMarketParams(Id.wrap(config.marketIdCbbtc));
        _validateMarketParams(cbbtcMarket, config.asset, IMorphoMarketV1AdapterV2(adapter).adaptiveCurveIrm());
        bytes memory liquidityData = abi.encode(cbbtcMarket);
        vault.setLiquidityAdapterAndData(adapter, liquidityData);
        console2.log("[7] liquidity adapter = cbBTC/USDC market");

        // --- 10. Abdicate BEFORE locking the abdicate selector (step 8 defers abdicate timelock) ---
        // IRREVERSIBLE: exactly these 5 selectors — registry + 4 gates. NO fee selectors.
        bytes4[5] memory abdicationSelectors = vaultAbdicationSelectors();
        console2.log("=== A-plan abdication (IRREVERSIBLE - 5 selectors only) ===");
        console2.log("  [0] setAdapterRegistry");
        console2.log("  [1] setReceiveSharesGate");
        console2.log("  [2] setSendSharesGate");
        console2.log("  [3] setReceiveAssetsGate");
        console2.log("  [4] setSendAssetsGate");
        console2.log("  NOT abdicating: setPerformanceFee, setManagementFee, cap/allocator/timelock selectors");
        for (uint256 i = 0; i < abdicationSelectors.length; i++) {
            _submitAndExecute(vault, abi.encodeCall(vault.abdicate, (abdicationSelectors[i])));
            require(vault.abdicated(abdicationSelectors[i]), "FAIL: abdication not recorded");
        }
        console2.log("[10] abdication complete - gates/registry permanently locked");

        // --- 8. Timelocks (increaseTimelock, IVaultV2.sol:76). abdicate selector locked AFTER step 10. ---
        _configureVaultTimelocks(vault, config.vaultTimelockDuration, true);
        _configureAdapterTimelocks(IMorphoMarketV1AdapterV2(adapter), config.adapterTimelockDuration);
        console2.log("[8] vault + adapter timelocks:", config.vaultTimelockDuration);

        // --- 9. Sentinel (owner-only setIsSentinel, IVaultV2.sol:59) ---
        if (config.sentinel != address(0)) {
            vault.setIsSentinel(config.sentinel, true);
            console2.log("[9] sentinel:", config.sentinel);
        } else {
            console2.log("[9] sentinel skipped (SENTINEL env empty)");
        }

        // --- 11. Role handoff to multisigs ---
        // Revoke deployer allocator while deployer is still curator (submit requires curator).
        if (config.allocator != deployer) {
            _submitAndExecute(vault, abi.encodeCall(vault.setIsAllocator, (deployer, false)));
        }
        vault.setCurator(config.curator);
        vault.setOwner(config.owner);
        console2.log("[11] deployer allocator revoked; owner/curator handed to multisigs");

        // --- 12. Final safety: deployer EOA must hold no authority ---
        require(vault.owner() == config.owner, "FAIL: owner handoff");
        require(vault.curator() == config.curator, "FAIL: curator handoff");
        require(vault.owner() != deployer, "FAIL: deployer still owner");
        require(vault.curator() != deployer, "FAIL: deployer still curator");
        require(!vault.isAllocator(deployer), "FAIL: deployer still allocator");

        require(vault.adapterRegistry() == config.adapterRegistry, "FAIL: adapterRegistry");
        require(vault.receiveSharesGate() == address(0), "FAIL: receiveSharesGate must stay open");
        require(vault.sendSharesGate() == address(0), "FAIL: sendSharesGate must stay open");
        require(vault.receiveAssetsGate() == address(0), "FAIL: receiveAssetsGate must stay open");
        require(vault.sendAssetsGate() == address(0), "FAIL: sendAssetsGate must stay open");
        require(!vault.abdicated(IVaultV2.setPerformanceFee.selector), "FAIL: performance fee must stay adjustable");
        require(!vault.abdicated(IVaultV2.setManagementFee.selector), "FAIL: management fee must stay adjustable");

        if (prankDeployer) vm.stopPrank();

        result.vault = address(vault);
        result.adapter = adapter;
        console2.log("=== Deploy complete (A-plan non-custodial) ===");
    }

    /// @dev morpho-api-reference.md §4: submit(data) then call vault with identical calldata.
    function _submitAndExecute(VaultV2 vault, bytes memory data) internal {
        vault.submit(data);
        (bool success,) = address(vault).call(data);
        require(success, "FAIL: submit-execute call reverted");
    }

    /// @dev Reverts unless marketId is in approvedMarketIds (cbBTC/USDC, wstETH/USDC only).
    function _configureApprovedMarketCaps(VaultV2 vault, address adapter, Config memory config, bytes32 marketId)
        internal
    {
        requireApprovedMarketId(marketId);

        MarketParams memory marketParams = IMorpho(config.morpho).idToMarketParams(Id.wrap(marketId));
        require(Id.unwrap(MarketParamsLib.id(marketParams)) == marketId, "FAIL: marketId vs params mismatch");
        _validateMarketParams(
            marketParams, config.asset, IMorphoMarketV1AdapterV2(adapter).adaptiveCurveIrm()
        );

        uint128 absoluteCap =
            marketId == config.marketIdCbbtc ? config.marketCapCbbtc : config.marketCapWsteth;
        uint128 collateralCap =
            marketId == config.marketIdCbbtc ? config.collateralCapCbbtc : config.collateralCapWsteth;

        bytes memory collateralIdData = abi.encode("collateralToken", marketParams.collateralToken);
        _submitAndExecute(vault, abi.encodeCall(vault.increaseAbsoluteCap, (collateralIdData, collateralCap)));
        _submitAndExecute(vault, abi.encodeCall(vault.increaseRelativeCap, (collateralIdData, RELATIVE_CAP)));

        bytes memory marketIdData = abi.encode("this/marketParams", adapter, marketParams);
        _submitAndExecute(vault, abi.encodeCall(vault.increaseAbsoluteCap, (marketIdData, absoluteCap)));
        _submitAndExecute(vault, abi.encodeCall(vault.increaseRelativeCap, (marketIdData, RELATIVE_CAP)));
    }

    function _validateMarketParams(MarketParams memory marketParams, address expectedAsset, address expectedIrm)
        internal
        pure
    {
        require(marketParams.loanToken == expectedAsset, "FAIL: loanToken != USDC");
        require(marketParams.irm == expectedIrm, "FAIL: IRM mismatch");
        require(marketParams.collateralToken != address(0), "FAIL: market not found");
    }

    function _executeVaultSeedDeposit(address depositor, VaultV2 vault, address asset, uint256 seedAmount) internal {
        uint256 balance = IERC20(asset).balanceOf(depositor);
        require(balance >= seedAmount, "FAIL: deployer insufficient USDC for SEED_DEPOSIT");
        IERC20(asset).approve(address(vault), seedAmount);
        vault.deposit(seedAmount, address(0xdead));
    }

    /// @param includeAbdicateTimelock Lock abdicate(bytes4) only after irreversible abdications are done.
    function _configureVaultTimelocks(VaultV2 vault, uint256 timelockDuration, bool includeAbdicateTimelock) internal {
        // increaseTimelock(bytes4,uint256) MUST be last — once its own timelock is raised, further
        // increaseTimelock calls require waiting (TimelockNotExpired). VaultV2.sol:458-465.
        bytes4[] memory selectors = new bytes4[](includeAbdicateTimelock ? 6 : 5);
        selectors[0] = IVaultV2.addAdapter.selector;
        selectors[1] = IVaultV2.increaseAbsoluteCap.selector;
        selectors[2] = IVaultV2.increaseRelativeCap.selector;
        selectors[3] = IVaultV2.setForceDeallocatePenalty.selector;
        selectors[4] = IVaultV2.removeAdapter.selector;
        if (includeAbdicateTimelock) {
            selectors[5] = IVaultV2.abdicate.selector;
        }

        for (uint256 i = 0; i < selectors.length; i++) {
            _submitAndExecute(vault, abi.encodeCall(vault.increaseTimelock, (selectors[i], timelockDuration)));
        }

        _submitAndExecute(vault, abi.encodeCall(vault.increaseTimelock, (IVaultV2.increaseTimelock.selector, timelockDuration)));
    }

    function _configureAdapterTimelocks(IMorphoMarketV1AdapterV2 adapter, uint256 timelockDuration) internal {
        bytes4[] memory selectors = new bytes4[](3);
        selectors[0] = IMorphoMarketV1AdapterV2.abdicate.selector;
        selectors[1] = IMorphoMarketV1AdapterV2.setSkimRecipient.selector;
        selectors[2] = IMorphoMarketV1AdapterV2.burnShares.selector;

        for (uint256 i = 0; i < selectors.length; i++) {
            adapter.submit(abi.encodeCall(adapter.increaseTimelock, (selectors[i], timelockDuration)));
            adapter.increaseTimelock(selectors[i], timelockDuration);
        }

        adapter.submit(abi.encodeCall(adapter.increaseTimelock, (IMorphoMarketV1AdapterV2.increaseTimelock.selector, timelockDuration)));
        adapter.increaseTimelock(IMorphoMarketV1AdapterV2.increaseTimelock.selector, timelockDuration);
    }

    function _writeDeploymentJson(address vault, address adapter, Config memory config) internal {
        bytes4[5] memory abdicated = vaultAbdicationSelectors();

        string memory obj = "deployment";
        string memory json = vm.serializeAddress(obj, "vault", vault);
        json = vm.serializeAddress(obj, "adapter", adapter);
        json = vm.serializeAddress(obj, "asset", config.asset);
        json = vm.serializeAddress(obj, "owner", config.owner);
        json = vm.serializeAddress(obj, "curator", config.curator);
        json = vm.serializeAddress(obj, "allocator", config.allocator);
        json = vm.serializeAddress(obj, "feeRecipient", config.feeRecipient);
        json = vm.serializeBytes32(obj, "marketIdCbbtc", config.marketIdCbbtc);
        json = vm.serializeBytes32(obj, "marketIdWsteth", config.marketIdWsteth);
        json = vm.serializeUint(obj, "capCbbtcAbsolute", config.marketCapCbbtc);
        json = vm.serializeUint(obj, "capWstethAbsolute", config.marketCapWsteth);
        json = vm.serializeUint(obj, "relativeCapWad", RELATIVE_CAP);
        json = vm.serializeUint(obj, "performanceFee", config.performanceFee);
        json = vm.serializeUint(obj, "managementFee", config.managementFee);
        json = vm.serializeUint(obj, "seedDeposit", config.seedDeposit);
        json = vm.serializeUint(obj, "vaultTimelock", config.vaultTimelockDuration);
        json = vm.serializeUint(obj, "adapterTimelock", config.adapterTimelockDuration);
        json = vm.serializeUint(obj, "chainId", block.chainid);

        string memory abdKey = "abdicatedSelectors";
        string memory abdObj = vm.serializeBytes32(abdKey, "setAdapterRegistry", bytes32(abdicated[0]));
        abdObj = vm.serializeBytes32(abdKey, "setReceiveSharesGate", bytes32(abdicated[1]));
        abdObj = vm.serializeBytes32(abdKey, "setSendSharesGate", bytes32(abdicated[2]));
        abdObj = vm.serializeBytes32(abdKey, "setReceiveAssetsGate", bytes32(abdicated[3]));
        abdObj = vm.serializeBytes32(abdKey, "setSendAssetsGate", bytes32(abdicated[4]));
        json = vm.serializeString(obj, "abdicatedSelectors", abdObj);

        vm.writeJson(json, "./deployments/dam-base.json");
    }
}
