// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IVaultV2} from "vault-v2/interfaces/IVaultV2.sol";

import {DamVaultConfig} from "./config/DamVaultConfig.sol";

/// @title CheckAbdication
/// @notice Read-only post-deploy verification: A-plan (fully non-custodial) vault state on Base.
/// @dev Selectors from IVaultV2.sol (lib/vault-v2). Infrastructure constants from DamVaultConfig.sol.
///      VAULT_ADDRESS=0x... forge script script/CheckAbdication.s.sol --rpc-url <RPC> -vvv
contract CheckAbdication is Script, DamVaultConfig {
    function run() external view {
        require(block.chainid == 8453, "FAIL: not on Base mainnet (chainid != 8453)");

        address vaultAddr = vm.envAddress("VAULT_ADDRESS");
        require(vaultAddr.code.length > 0, "FAIL: no contract bytecode at VAULT_ADDRESS");

        address expectedOwner = loadOwner();
        address expectedCurator = loadCurator();
        address expectedFeeRecipient = loadFeeRecipient();
        address deployer = vm.envAddress("DEPLOYER_ADDRESS");

        IVaultV2 vault = IVaultV2(vaultAddr);

        console2.log("=== CheckAbdication: A-plan vault state ===");
        console2.log("vault:", vaultAddr);

        _requireAbdicated(vault, IVaultV2.setAdapterRegistry.selector, "setAdapterRegistry", true);
        _requireAbdicated(vault, IVaultV2.setReceiveSharesGate.selector, "setReceiveSharesGate", true);
        _requireAbdicated(vault, IVaultV2.setSendSharesGate.selector, "setSendSharesGate", true);
        _requireAbdicated(vault, IVaultV2.setReceiveAssetsGate.selector, "setReceiveAssetsGate", true);
        _requireAbdicated(vault, IVaultV2.setSendAssetsGate.selector, "setSendAssetsGate", true);

        _requireAbdicated(vault, IVaultV2.setPerformanceFee.selector, "setPerformanceFee", false);
        _requireAbdicated(vault, IVaultV2.setManagementFee.selector, "setManagementFee", false);

        address owner = vault.owner();
        require(owner == expectedOwner, "FAIL: owner() != env OWNER");
        require(owner != deployer, "FAIL: owner() is still deployer");
        console2.log("OK: owner() == env OWNER and owner() != deployer");

        address curator = vault.curator();
        require(curator == expectedCurator, "FAIL: curator() != env CURATOR");
        console2.log("OK: curator() == env CURATOR");

        require(vault.performanceFee() == PERFORMANCE_FEE, "FAIL: performanceFee() != 0.1e18");
        require(vault.managementFee() == MANAGEMENT_FEE, "FAIL: managementFee() != 0");
        console2.log("OK: performanceFee() == 0.1e18, managementFee() == 0");

        address feeRecipient = vault.performanceFeeRecipient();
        require(feeRecipient == expectedFeeRecipient, "FAIL: performanceFeeRecipient() != env FEE_RECIPIENT");
        console2.log("OK: performanceFeeRecipient() == env FEE_RECIPIENT");

        address registry = vault.adapterRegistry();
        require(registry == ADAPTER_REGISTRY, "FAIL: adapterRegistry() != verified ADAPTER_REGISTRY constant");
        console2.log("OK: adapterRegistry() == verified ADAPTER_REGISTRY (0x5C2531Cbd2cf112Cf687da3Cd536708aDd7DB10a)");

        console2.log("=== CheckAbdication passed (12/12) ===");
    }

    function _requireAbdicated(IVaultV2 vault, bytes4 selector, string memory name, bool expected) internal view {
        bool actual = vault.abdicated(selector);
        if (actual != expected) {
            if (expected) {
                revert(string.concat("FAIL: abdicated(", name, ") expected true"));
            } else {
                revert(string.concat("FAIL: abdicated(", name, ") expected false"));
            }
        }
        if (expected) {
            console2.log(string.concat("OK: abdicated(", name, ") == true"));
        } else {
            console2.log(string.concat("OK: abdicated(", name, ") == false"));
        }
    }
}
