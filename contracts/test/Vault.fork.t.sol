// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {Test, console, stdError} from "forge-std/Test.sol";
import {IERC20} from "openzeppelin-contracts/contracts/token/ERC20/IERC20.sol";

import {IVaultV2} from "vault-v2/interfaces/IVaultV2.sol";
import {VaultV2} from "vault-v2/VaultV2.sol";
import {ErrorsLib} from "vault-v2/libraries/ErrorsLib.sol";
import {MAX_PERFORMANCE_FEE} from "vault-v2/libraries/ConstantsLib.sol";
import {IMorpho, MarketParams, Id} from "morpho-blue/src/interfaces/IMorpho.sol";
import {MarketParamsLib} from "morpho-blue/src/libraries/MarketParamsLib.sol";
import {IMorphoMarketV1AdapterV2} from "vault-v2/adapters/interfaces/IMorphoMarketV1AdapterV2.sol";

import {DamVaultConfig} from "../script/config/DamVaultConfig.sol";
import {DeployVault} from "../script/DeployVault.s.sol";

/// @title VaultForkTest
/// @notice Base mainnet fork tests — functional + A-plan security guards.
contract VaultForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant CBBTC = 0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf;
    address constant WSTETH = 0xc1CBa3fCea344f92D9239c08C0568f6F2F0ee452;
    address constant VAULT_V2_FACTORY = 0x4501125508079A99ebBebCE205DeC9593C2b5857;
    address constant ADAPTER_FACTORY = 0x9a1B378C43BA535cDB89934230F0D3890c51C0EB;
    address constant ADAPTER_REGISTRY = 0x5C2531Cbd2cf112Cf687da3Cd536708aDd7DB10a;
    address constant MORPHO = 0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb;

    bytes32 constant MARKET_ID_CBBTC = 0x9103c3b4e834476c9a62ea009ba2c884ee42e94e6e314a26f04d312434191836;
    bytes32 constant MARKET_ID_WSTETH = 0xa066f3893b780833699043f824e5bb88b8df039886f524f62b9a1ac83cb7f1f0;

    uint256 constant PERF_FEE = 0.1e18;
    uint256 constant SEED = 50e6;
    uint128 constant CAP_CBBTC = 500_000000000;
    uint128 constant CAP_WSTETH = 250_000000000;

    address deployer = makeAddr("deployer");
    address multisigOwner = makeAddr("multisigOwner");
    address multisigCurator = makeAddr("multisigCurator");
    address feeRecipient = makeAddr("feeRecipient");
    address multisigAllocator = makeAddr("multisigAllocator");
    address multisigSentinel = makeAddr("multisigSentinel");
    address user = makeAddr("user");
    address attacker = makeAddr("attacker");

    DeployVault deployScript;
    VaultV2 vault;
    address adapter;

    function setUp() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string("https://mainnet.base.org"));
        vm.createSelectFork(rpc);

        deployScript = new DeployVault();
        deal(USDC, deployer, 100_000_000e6);
    }

    function _baseConfig() internal view returns (DamVaultConfig.Config memory config) {
        config.owner = multisigOwner;
        config.curator = multisigCurator;
        config.allocator = multisigAllocator;
        config.sentinel = address(0);
        config.feeRecipient = feeRecipient;
        config.asset = USDC;
        config.vaultV2Factory = VAULT_V2_FACTORY;
        config.morphoMarketAdapterFactory = ADAPTER_FACTORY;
        config.adapterRegistry = ADAPTER_REGISTRY;
        config.morpho = MORPHO;
        config.marketIdCbbtc = MARKET_ID_CBBTC;
        config.marketIdWsteth = MARKET_ID_WSTETH;
        config.collateralCbbtc = CBBTC;
        config.collateralWsteth = WSTETH;
        config.marketCapCbbtc = CAP_CBBTC;
        config.marketCapWsteth = CAP_WSTETH;
        config.collateralCapCbbtc = CAP_CBBTC;
        config.collateralCapWsteth = CAP_WSTETH;
        config.performanceFee = PERF_FEE;
        config.managementFee = 0;
        config.seedDeposit = SEED;
        config.vaultTimelockDuration = 259_200;
        config.adapterTimelockDuration = 259_200;
        config.vaultName = "DAM Safe Yield USDC";
        config.vaultSymbol = "damUSDC";
    }

    function _deploy(DamVaultConfig.Config memory config) internal {
        DeployVault.DeploymentResult memory result = deployScript.deployForTest(config, deployer);
        vault = VaultV2(result.vault);
        adapter = result.adapter;
    }

    function test_DeployAndDepositWithdrawRoundTrip() public {
        _deploy(_baseConfig());

        uint256 depositAmount = 1_000e6;
        deal(USDC, user, depositAmount);

        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        uint256 shares = vault.deposit(depositAmount, user);
        assertGt(shares, 0, "shares minted");
        uint256 withdrawn = vault.redeem(shares, user, user);
        vm.stopPrank();

        assertApproxEqAbs(withdrawn, depositAmount, 2, "round-trip amount");
    }

    function test_FeeConfiguration() public {
        _deploy(_baseConfig());
        assertEq(vault.performanceFee(), PERF_FEE);
        assertEq(vault.performanceFeeRecipient(), feeRecipient);
        assertEq(vault.managementFee(), 0);
    }

    function test_DeployerHasNoRemainingAuthority() public {
        _deploy(_baseConfig());
        assertEq(vault.owner(), multisigOwner);
        assertEq(vault.curator(), multisigCurator);
        assertFalse(vault.isAllocator(deployer));
    }

    function test_APlanAbdication() public {
        _deploy(_baseConfig());
        assertTrue(vault.abdicated(IVaultV2.setAdapterRegistry.selector));
        assertTrue(vault.abdicated(IVaultV2.setReceiveSharesGate.selector));
        assertTrue(vault.abdicated(IVaultV2.setSendSharesGate.selector));
        assertTrue(vault.abdicated(IVaultV2.setReceiveAssetsGate.selector));
        assertTrue(vault.abdicated(IVaultV2.setSendAssetsGate.selector));
        assertFalse(vault.abdicated(IVaultV2.setPerformanceFee.selector));
        assertFalse(vault.abdicated(IVaultV2.setManagementFee.selector));
    }

    function test_TimelockEnabledAfterDeploy() public {
        _deploy(_baseConfig());
        assertGe(vault.timelock(IVaultV2.addAdapter.selector), 259_200);
        assertGe(vault.timelock(IVaultV2.abdicate.selector), 259_200);
    }

    function test_SeedDepositWithinCap() public {
        DamVaultConfig.Config memory config = _baseConfig();
        config.seedDeposit = 1001e6;
        vm.expectRevert("FAIL: SEED_DEPOSIT above MAX_SEED_DEPOSIT (1000 USDC)");
        deployScript.deployForTest(config, deployer);
    }

    function test_UnapprovedMarketIdRejectedInConfig() public {
        DamVaultConfig.Config memory config = _baseConfig();
        config.marketIdWsteth = bytes32(uint256(1));
        vm.expectRevert("FAIL: MARKET_ID_WSTETH constant mismatch");
        deployScript.deployForTest(config, deployer);
    }

    function test_FirstDepositorGetsReasonableShares() public {
        _deploy(_baseConfig());

        uint256 depositAmount = 1_000e6;
        deal(USDC, user, depositAmount);

        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        uint256 shares = vault.deposit(depositAmount, user);
        vm.stopPrank();

        uint256 assets = vault.convertToAssets(shares);
        assertApproxEqAbs(assets, depositAmount, 2, "share/asset conversion drift");
    }

    // -------------------------------------------------------------------------
    // Behavior-based security tests (vm.expectRevert on attack transactions)
    // -------------------------------------------------------------------------

    function test_DeployerCannotChangeFeeAfterHandoff() public {
        _deploy(_baseConfig());

        vm.startPrank(deployer);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.submit(abi.encodeCall(vault.setPerformanceFee, (0.5e18)));
        vm.expectRevert(ErrorsLib.DataNotTimelocked.selector);
        vault.setPerformanceFee(0.5e18);
        vm.stopPrank();
    }

    function test_AbdicatedGateCannotBeSet() public {
        _deploy(_baseConfig());

        address maliciousGate = makeAddr("maliciousGate");
        bytes memory data = abi.encodeCall(vault.setReceiveSharesGate, (maliciousGate));

        vm.startPrank(multisigCurator);
        vault.submit(data);
        vm.expectRevert(ErrorsLib.Abdicated.selector);
        vault.setReceiveSharesGate(maliciousGate);
        vm.stopPrank();
    }

    function test_DeployerCannotBecomeOwnerAgain() public {
        _deploy(_baseConfig());

        vm.startPrank(deployer);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.setOwner(deployer);
        vm.stopPrank();
    }

    function test_AllocatorCannotExceedMarketCap() public {
        _deploy(_baseConfig());

        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        MarketParams memory wstethMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_WSTETH));

        // Vault total assets <= CAP_CBBTC; exceed must target wstETH market id (250k cap).
        uint256 depositAmount = uint256(CAP_CBBTC) - SEED;
        deal(USDC, user, depositAmount);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        vault.deposit(depositAmount, user);
        vm.stopPrank();

        uint256 cbbtcAllocated =
            IMorphoMarketV1AdapterV2(adapter).allocation(cbbtcMarket);

        vm.startPrank(multisigAllocator);
        vault.deallocate(adapter, abi.encode(cbbtcMarket), cbbtcAllocated);
        // +1 USDC over wstETH cap (Morpho share rounding absorbs +1 wei attempts).
        vm.expectRevert(ErrorsLib.AbsoluteCapExceeded.selector);
        vault.allocate(adapter, abi.encode(wstethMarket), uint256(CAP_WSTETH) + 1e6);
        vm.stopPrank();
    }

    // -------------------------------------------------------------------------
    // Red-team / adversarial tests (pre-mainnet)
    // -------------------------------------------------------------------------

    function _configWithSentinel() internal view returns (DamVaultConfig.Config memory config) {
        config = _baseConfig();
        config.sentinel = multisigSentinel;
    }

    function _warpExecuteCurator(bytes memory data) internal {
        vm.startPrank(multisigCurator);
        vault.submit(data);
        bytes4 selector = bytes4(data);
        vm.warp(block.timestamp + vault.timelock(selector) + 1);
        (bool ok,) = address(vault).call(data);
        require(ok, "curator timelocked call failed");
        vm.stopPrank();
    }

    function _rogueMarketParams() internal view returns (MarketParams memory params) {
        params = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        params.lltv += 1;
        bytes32 rogueId = Id.unwrap(MarketParamsLib.id(params));
        assertTrue(rogueId != MARKET_ID_CBBTC && rogueId != MARKET_ID_WSTETH, "rogue id must differ");
        assertEq(vault.absoluteCap(_marketCapIdFromParams(params)), 0, "rogue market must be uncapped");
    }

    /// @dev Fork measurement: Σ expectedSupplyAssets + idle vs totalAssets; allocation(marketCapId) sanity.
    function test_AllocationsMeasureFork() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        MarketParams memory wstethMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_WSTETH));

        // User deposit — liquidity adapter forwards to cbBTC market (DeployVault step 7).
        uint256 userDeposit = 10_000e6;
        deal(USDC, user, userDeposit);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), userDeposit);
        vault.deposit(userDeposit, user);
        vm.stopPrank();

        bytes32 cbbtcCapId = _marketCapIdFromParams(cbbtcMarket);
        bytes32 wstethCapId = _marketCapIdFromParams(wstethMarket);

        uint256 totalAssets = vault.totalAssets();
        uint256 vaultUsdcIdle = IERC20(USDC).balanceOf(address(vault));
        uint256 expCbbtc = IMorphoMarketV1AdapterV2(adapter).expectedSupplyAssets(MARKET_ID_CBBTC);
        uint256 expWsteth = IMorphoMarketV1AdapterV2(adapter).expectedSupplyAssets(MARKET_ID_WSTETH);
        uint256 sumExpected = expCbbtc + expWsteth;
        uint256 idleFormula = totalAssets >= sumExpected ? totalAssets - sumExpected : 0;
        int256 deltaSigned = int256(totalAssets) - int256(sumExpected + idleFormula);
        uint256 deltaAbs = deltaSigned >= 0 ? uint256(deltaSigned) : uint256(-deltaSigned);

        uint256 vaultAllocCbbtc = vault.allocation(cbbtcCapId);
        uint256 absCapCbbtc = vault.absoluteCap(cbbtcCapId);
        uint256 relCapCbbtc = vault.relativeCap(cbbtcCapId);

        bool invariantOk = !(expCbbtc > 0 && absCapCbbtc == 0);

        console.log("=== AllocationsMeasureFork (Base fork) ===");
        console.log("totalAssets:", totalAssets);
        console.log("vault USDC balance (on-chain idle):", vaultUsdcIdle);
        console.log("expectedSupplyAssets cbBTC:", expCbbtc);
        console.log("expectedSupplyAssets wstETH:", expWsteth);
        console.log("sum expectedSupplyAssets:", sumExpected);
        console.log("idle (totalAssets - sumExpected):", idleFormula);
        console.log("|totalAssets - (sumExpected + idle)| wei:", deltaAbs);
        console.log("vaultUsdcIdle vs idleFormula diff wei:", vaultUsdcIdle > idleFormula ? vaultUsdcIdle - idleFormula : idleFormula - vaultUsdcIdle);
        console.log("--- cbBTC marketCapId ---");
        console.logBytes32(cbbtcCapId);
        console.log("allocation(marketCapId):", vaultAllocCbbtc);
        console.log("absoluteCap:", absCapCbbtc);
        console.log("relativeCap (WAD):", relCapCbbtc);
        console.log("expectedSupplyAssets > 0 && absoluteCap == 0 (invariant violation):", !invariantOk);
        console.log("oracle cbBTC:", cbbtcMarket.oracle);
        console.log("oracle wstETH:", wstethMarket.oracle);
        console.log("wstethCapId unused read allocation:", vault.allocation(wstethCapId));

        assertLe(deltaAbs, 1, "rounding: at most 1 wei (identity totalAssets = sumExpected + idle)");
        assertGt(vaultAllocCbbtc, 0, "allocation(marketCapId) must be non-zero after deposit");
        assertTrue(invariantOk, "invariant: must not classify active market as cap-0 error");
    }

    function _marketCapIdFromParams(MarketParams memory params) internal view returns (bytes32) {
        return keccak256(abi.encode("this/marketParams", adapter, params));
    }

    /// @dev Attacks: random EOA calls allocator-only allocate().
    function test_RandomUserCannotAllocate() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));

        vm.prank(attacker);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.allocate(adapter, abi.encode(cbbtcMarket), 1e6);
    }

    /// @dev Attacks: random EOA sets performance fee via timelocked curator path.
    function test_RandomUserCannotSetFee() public {
        _deploy(_baseConfig());

        vm.startPrank(attacker);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.submit(abi.encodeCall(vault.setPerformanceFee, (0.2e18)));
        vm.expectRevert(ErrorsLib.DataNotTimelocked.selector);
        vault.setPerformanceFee(0.2e18);
        vm.stopPrank();
    }

    /// @dev Attacks: random EOA transfers curator role.
    function test_RandomUserCannotSetCurator() public {
        _deploy(_baseConfig());

        vm.prank(attacker);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.setCurator(attacker);
    }

    /// @dev Attacks: random EOA transfers ownership.
    function test_RandomUserCannotSetOwner() public {
        _deploy(_baseConfig());

        vm.prank(attacker);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.setOwner(attacker);
    }

    /// @dev Attacks: sentinel tries to increase caps or add adapters (reduction-only role).
    function test_SentinelCannotIncreaseCap() public {
        _deploy(_configWithSentinel());
        assertTrue(vault.isSentinel(multisigSentinel));

        bytes memory marketIdData = abi.encode(
            "this/marketParams",
            adapter,
            IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC))
        );

        vm.startPrank(multisigSentinel);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.submit(abi.encodeCall(vault.increaseAbsoluteCap, (marketIdData, CAP_CBBTC + 1e6)));
        vm.expectRevert(ErrorsLib.DataNotTimelocked.selector);
        vault.increaseAbsoluteCap(marketIdData, CAP_CBBTC + 1e6);
        vm.expectRevert(ErrorsLib.Unauthorized.selector);
        vault.submit(abi.encodeCall(vault.addAdapter, (address(0xdead))));
        vm.stopPrank();
    }

    /// @dev Attacks: allocator routes funds to an uncapped / unapproved market id.
    function test_AllocatorCannotAddNewMarket() public {
        _deploy(_baseConfig());
        MarketParams memory rogue = _rogueMarketParams();

        vm.prank(multisigAllocator);
        vm.expectRevert(ErrorsLib.ZeroAbsoluteCap.selector);
        vault.allocate(adapter, abi.encode(rogue), 0);
    }

    /// @dev Attacks: post-abdication registry swap to smuggle adapters.
    function test_CannotReAddRegistryAfterAbdicate() public {
        _deploy(_baseConfig());
        address maliciousRegistry = makeAddr("maliciousRegistry");

        vm.startPrank(multisigCurator);
        vault.submit(abi.encodeCall(vault.setAdapterRegistry, (maliciousRegistry)));
        vm.expectRevert(ErrorsLib.Abdicated.selector);
        vault.setAdapterRegistry(maliciousRegistry);
        vm.stopPrank();
    }

    /// @dev Attacks: direct USDC donation inflates share price to exploit next depositor.
    function test_DonationDoesNotBreakSharePrice() public {
        _deploy(_baseConfig());

        uint256 depositAmount = 1_000e6;
        deal(USDC, user, depositAmount);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        vault.deposit(depositAmount, user);
        vm.stopPrank();

        uint256 sharesBefore = vault.totalSupply();
        uint256 assetsPerShareBefore = vault.convertToAssets(1e18);

        deal(USDC, attacker, 1_000_000e6);
        vm.prank(attacker);
        IERC20(USDC).transfer(address(vault), 1_000_000e6);
        vault.accrueInterest();

        uint256 assetsPerShareAfter = vault.convertToAssets(1e18);
        assertGe(assetsPerShareAfter, assetsPerShareBefore, "donation must not deflate share price");

        address victim = makeAddr("victim");
        deal(USDC, victim, depositAmount);
        vm.startPrank(victim);
        IERC20(USDC).approve(address(vault), depositAmount);
        uint256 victimShares = vault.deposit(depositAmount, victim);
        uint256 victimAssets = vault.previewRedeem(victimShares);
        vm.stopPrank();

        assertApproxEqAbs(victimAssets, depositAmount, 2, "victim must not mint excess claim on donated assets");
        assertGt(vault.totalSupply(), sharesBefore, "victim shares must exist");
    }

    /// @dev Attacks: over-redeem / steal another user's shares without allowance.
    function test_WithdrawCannotExceedOwned() public {
        _deploy(_baseConfig());

        uint256 depositAmount = 500e6;
        deal(USDC, user, depositAmount);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        uint256 shares = vault.deposit(depositAmount, user);
        vm.stopPrank();

        vm.startPrank(user);
        vm.expectRevert();
        vault.redeem(shares + 1, user, user);
        vm.stopPrank();

        vm.prank(attacker);
        vm.expectRevert();
        vault.redeem(shares, attacker, user);
    }

    /// @dev Attacks: forceDeallocate penalty bypass / value extraction from onBehalf victim.
    function test_ForceDeallocatePenaltyApplies() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));

        uint256 penalty = 0.01e18;
        _warpExecuteCurator(abi.encodeCall(vault.setForceDeallocatePenalty, (adapter, penalty)));

        uint256 depositAmount = 10_000e6;
        deal(USDC, user, depositAmount);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), depositAmount);
        uint256 sharesBefore = vault.deposit(depositAmount, user);
        vm.stopPrank();

        uint256 forceAmount = 500e6;
        uint256 expectedPenaltyAssets = forceAmount * penalty / 1e18;

        vm.prank(user);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), forceAmount, user);

        assertLt(vault.balanceOf(user), sharesBefore, "penalty must burn onBehalf shares");
        assertGe(
            vault.convertToAssets(sharesBefore - vault.balanceOf(user)),
            expectedPenaltyAssets > 0 ? expectedPenaltyAssets - 1 : 0,
            "penalty assets must be charged"
        );

        uint256 attackerUsdcBefore = IERC20(USDC).balanceOf(attacker);
        vm.prank(attacker);
        vm.expectRevert(stdError.arithmeticError);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), forceAmount, user);
        assertEq(IERC20(USDC).balanceOf(attacker), attackerUsdcBefore, "attacker must not extract USDC");
    }

    /// @dev Peer-review: trace third-party forceDeallocate with varied share allowances.
    function test_ForceDeallocateThirdParty_zeroAllowance_reverts() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        _warpExecuteCurator(abi.encodeCall(vault.setForceDeallocatePenalty, (adapter, 0.01e18)));

        deal(USDC, user, 10_000e6);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), 10_000e6);
        vault.deposit(10_000e6, user);
        vm.stopPrank();

        assertEq(vault.allowance(user, attacker), 0);

        vm.prank(attacker);
        vm.expectRevert(stdError.arithmeticError);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), 500e6, user);
    }

    function test_ForceDeallocateThirdParty_insufficientAllowance_reverts() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        _warpExecuteCurator(abi.encodeCall(vault.setForceDeallocatePenalty, (adapter, 0.01e18)));

        deal(USDC, user, 10_000e6);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), 10_000e6);
        vault.deposit(10_000e6, user);
        vault.approve(attacker, 1);
        vm.stopPrank();

        vm.prank(attacker);
        vm.expectRevert(stdError.arithmeticError);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), 500e6, user);
    }

    function test_ForceDeallocateThirdParty_maxAllowance_noUsdcToAttacker() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        _warpExecuteCurator(abi.encodeCall(vault.setForceDeallocatePenalty, (adapter, 0.01e18)));

        deal(USDC, user, 10_000e6);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), 10_000e6);
        uint256 userSharesBefore = vault.deposit(10_000e6, user);
        vault.approve(attacker, type(uint256).max);
        vm.stopPrank();

        uint256 attackerUsdcBefore = IERC20(USDC).balanceOf(attacker);
        uint256 attackerSharesBefore = vault.balanceOf(attacker);

        vm.prank(attacker);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), 500e6, user);

        assertLt(vault.balanceOf(user), userSharesBefore, "victim shares penalized");
        assertEq(IERC20(USDC).balanceOf(attacker), attackerUsdcBefore, "attacker receives no USDC");
        assertEq(vault.balanceOf(attacker), attackerSharesBefore, "attacker receives no shares");
    }

    function test_ForceDeallocateThirdParty_maxAllowance_attackerWithShares_noNetExtract() public {
        _deploy(_baseConfig());
        MarketParams memory cbbtcMarket = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        _warpExecuteCurator(abi.encodeCall(vault.setForceDeallocatePenalty, (adapter, 0.01e18)));

        deal(USDC, user, 10_000e6);
        deal(USDC, attacker, 10_000e6);
        vm.startPrank(user);
        IERC20(USDC).approve(address(vault), 10_000e6);
        vault.deposit(10_000e6, user);
        vault.approve(attacker, type(uint256).max);
        vm.stopPrank();
        vm.startPrank(attacker);
        IERC20(USDC).approve(address(vault), 10_000e6);
        uint256 attackerShares = vault.deposit(10_000e6, attacker);
        vm.stopPrank();

        uint256 attackerUsdcBefore = IERC20(USDC).balanceOf(attacker);
        uint256 attackerAssetsBefore = vault.convertToAssets(attackerShares);

        vm.prank(attacker);
        vault.forceDeallocate(adapter, abi.encode(cbbtcMarket), 500e6, user);

        uint256 attackerUsdcAfter = IERC20(USDC).balanceOf(attacker);
        uint256 attackerAssetsAfter = vault.convertToAssets(vault.balanceOf(attacker));

        assertEq(attackerUsdcAfter, attackerUsdcBefore, "attacker must not receive USDC");
        assertLe(attackerAssetsAfter, attackerAssetsBefore + 1, "attacker cannot net-extract victim value");
    }

    /// @dev Attacks: curator sets 100% performance fee to drain yield.
    function test_FeeCannotExceedMax() public {
        _deploy(_baseConfig());

        vm.startPrank(multisigCurator);
        vault.submit(abi.encodeCall(vault.setPerformanceFee, (MAX_PERFORMANCE_FEE + 1)));
        vm.warp(block.timestamp + vault.timelock(IVaultV2.setPerformanceFee.selector) + 1);
        vm.expectRevert(ErrorsLib.FeeTooHigh.selector);
        vault.setPerformanceFee(MAX_PERFORMANCE_FEE + 1);
        vm.stopPrank();
    }

    /// @dev Attacks: exposure to markets with unverified oracles via non-zero caps.
    function test_VaultOnlyExposedToApprovedOracles() public {
        _deploy(_baseConfig());

        MarketParams memory cbbtc = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_CBBTC));
        MarketParams memory wsteth = IMorpho(MORPHO).idToMarketParams(Id.wrap(MARKET_ID_WSTETH));
        MarketParams memory rogue = _rogueMarketParams();

        assertGt(vault.absoluteCap(_marketCapIdFromParams(cbbtc)), 0, "cbBTC cap must be set");
        assertGt(vault.absoluteCap(_marketCapIdFromParams(wsteth)), 0, "wstETH cap must be set");
        assertEq(vault.absoluteCap(_marketCapIdFromParams(rogue)), 0, "rogue oracle/market cap must be zero");

        assertEq(cbbtc.collateralToken, CBBTC);
        assertEq(wsteth.collateralToken, WSTETH);
        assertTrue(cbbtc.oracle != address(0));
        assertTrue(wsteth.oracle != address(0));
        assertTrue(IMorpho(MORPHO).market(Id.wrap(MARKET_ID_CBBTC)).lastUpdate > 0);
        assertTrue(IMorpho(MORPHO).market(Id.wrap(MARKET_ID_WSTETH)).lastUpdate > 0);
    }
}
