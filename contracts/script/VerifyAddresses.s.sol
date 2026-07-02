// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";

import {AddressPreflight} from "./AddressPreflight.sol";

/// @title VerifyAddresses
/// @notice Read-only preflight checks on a Base fork. Revert on any mismatch — do not deploy until checks pass.
/// @dev Preflight: forge script script/VerifyAddresses.s.sol --rpc-url $BASE_RPC_URL -vvv
contract VerifyAddresses is Script, AddressPreflight {
    function run() external view {
        require(block.chainid == 8453, "FAIL: not on Base mainnet fork (chainid != 8453); use --rpc-url $BASE_RPC_URL");
        runPreflightChecks();
        console.log("=== All VerifyAddresses checks passed ===");
    }
}
