// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {IERC4626} from "vault-v2/interfaces/IERC4626.sol";

/// @title PositionReader
/// @notice Read-only vault share balance helper for off-chain indexer / Glass UI.
contract PositionReader {
    /// @dev Returns raw share balance (uint256) for a wallet in a Morpho Vault V2 ERC-4626 share token.
    function sharesOf(address vault, address wallet) external view returns (uint256) {
        return IERC4626(vault).balanceOf(wallet);
    }

    /// @dev Returns underlying asset value of a wallet's shares at current exchange rate.
    function assetsOf(address vault, address wallet) external view returns (uint256) {
        uint256 shares = IERC4626(vault).balanceOf(wallet);
        return IERC4626(vault).convertToAssets(shares);
    }
}
