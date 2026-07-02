// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.28;

import {console} from "forge-std/Script.sol";
import {IERC20Metadata} from "openzeppelin-contracts/contracts/token/ERC20/extensions/IERC20Metadata.sol";

import {IVaultV2Factory} from "vault-v2/interfaces/IVaultV2Factory.sol";
import {IMorphoMarketV1AdapterV2Factory} from "vault-v2/adapters/interfaces/IMorphoMarketV1AdapterV2Factory.sol";
import {IMorpho, MarketParams, Id, Market} from "morpho-blue/src/interfaces/IMorpho.sol";

import {DamVaultConfig} from "./config/DamVaultConfig.sol";

/// @title AddressPreflight
/// @notice Shared on-chain read-only checks (VerifyAddresses + DeployVault step 0).
abstract contract AddressPreflight is DamVaultConfig {
    bytes4 internal constant CREATE_VAULT_V2_SELECTOR = IVaultV2Factory.createVaultV2.selector;

    struct TokenExpectation {
        string symbol;
        uint8 decimals;
    }

    /// @dev Uses hardcoded DamVaultConfig constants — no env address loading.
    function runPreflightChecks() internal view {
        console.log("=== DAM AddressPreflight (DamVaultConfig constants) ===");

        _verifyErc20Metadata(USDC, "USDC", TokenExpectation({symbol: "USDC", decimals: 6}));
        _verifyErc20Metadata(CBBTC, "cbBTC", TokenExpectation({symbol: "cbBTC", decimals: 8}));
        _verifyErc20Metadata(WSTETH, "wstETH", TokenExpectation({symbol: "wstETH", decimals: 18}));

        _verifyMarketAdapterFactory(ADAPTER_V2_FACTORY, MORPHO);
        _verifyCodeExists(ADAPTER_REGISTRY, "ADAPTER_REGISTRY");

        _verifyMarket(MORPHO, MARKET_ID_CBBTC, "MARKET_ID_CBBTC", USDC, CBBTC);
        _verifyMarket(MORPHO, MARKET_ID_WSTETH, "MARKET_ID_WSTETH", USDC, WSTETH);

        _verifyMorpho(MORPHO);
        _verifyVaultV2Factory(VAULT_V2_FACTORY);

        console.log("=== AddressPreflight passed ===");
    }

    function _verifyCodeExists(address target, string memory label) internal view {
        require(target != address(0), string.concat("FAIL: ", label, " is zero address"));
        uint256 codeSize;
        assembly {
            codeSize := extcodesize(target)
        }
        require(codeSize > 0, string.concat("FAIL: ", label, " has no contract code on fork"));
        console.log(string.concat("OK: ", label, " bytecode at"), target);
    }

    function _verifyMarketAdapterFactory(address factory, address expectedMorpho) internal view {
        _verifyCodeExists(factory, "MORPHO_MARKET_V1_ADAPTER_V2_FACTORY");

        address morpho = IMorphoMarketV1AdapterV2Factory(factory).morpho();
        require(
            morpho == expectedMorpho,
            string.concat(
                "FAIL: MORPHO_MARKET_V1_ADAPTER_V2_FACTORY.morpho() mismatch, expected ",
                _addressToString(expectedMorpho),
                ", got ",
                _addressToString(morpho)
            )
        );
        console.log("OK: MORPHO_MARKET_V1_ADAPTER_V2_FACTORY.morpho() == MORPHO", morpho);

        address adaptiveCurveIrm = IMorphoMarketV1AdapterV2Factory(factory).adaptiveCurveIrm();
        uint256 irmCodeSize;
        assembly {
            irmCodeSize := extcodesize(adaptiveCurveIrm)
        }
        require(adaptiveCurveIrm != address(0), "FAIL: adaptiveCurveIrm() returned zero address");
        require(irmCodeSize > 0, "FAIL: adaptiveCurveIrm() has no contract code on fork");
        console.log("OK: adaptiveCurveIrm() bytecode at", adaptiveCurveIrm);
    }

    function _verifyVaultV2Factory(address factory) internal view {
        _verifyCodeExists(factory, "VAULT_V2_FACTORY");

        require(
            _codeContainsSelector(factory, IVaultV2Factory.isVaultV2.selector),
            "FAIL: VAULT_V2_FACTORY bytecode missing isVaultV2 selector"
        );
        require(
            _codeContainsSelector(factory, CREATE_VAULT_V2_SELECTOR),
            "FAIL: VAULT_V2_FACTORY bytecode missing createVaultV2 selector"
        );

        bool isVault = IVaultV2Factory(factory).isVaultV2(address(0xdead));
        isVault;
        console.log("OK: VAULT_V2_FACTORY interface probe", factory);
    }

    function _verifyMorpho(address morpho) internal view {
        _verifyCodeExists(morpho, "MORPHO");
    }

    function _verifyErc20Metadata(address token, string memory label, TokenExpectation memory expected)
        internal
        view
    {
        _verifyCodeExists(token, label);

        string memory symbol = IERC20Metadata(token).symbol();
        uint8 decimals = IERC20Metadata(token).decimals();

        require(
            keccak256(bytes(symbol)) == keccak256(bytes(expected.symbol)),
            string.concat("FAIL: ", label, " symbol mismatch, expected ", expected.symbol, ", got ", symbol)
        );
        require(
            decimals == expected.decimals,
            string.concat(
                "FAIL: ",
                label,
                " decimals mismatch, expected ",
                _u8ToString(expected.decimals),
                ", got ",
                _u8ToString(decimals)
            )
        );

        console.log(string.concat("OK: ", label, " symbol==", expected.symbol, " decimals=="), decimals);
    }

    function _verifyMarket(
        address morpho,
        bytes32 marketId,
        string memory label,
        address expectedLoanToken,
        address expectedCollateralToken
    ) internal view {
        require(marketId != bytes32(0), string.concat("FAIL: ", label, " is zero"));

        MarketParams memory params = IMorpho(morpho).idToMarketParams(Id.wrap(marketId));
        Market memory market = IMorpho(morpho).market(Id.wrap(marketId));

        require(params.loanToken != address(0), string.concat("FAIL: ", label, " loanToken is zero"));
        require(params.collateralToken != address(0), string.concat("FAIL: ", label, " collateralToken is zero"));
        require(params.oracle != address(0), string.concat("FAIL: ", label, " oracle is zero"));
        require(params.irm != address(0), string.concat("FAIL: ", label, " irm is zero"));
        require(params.lltv > 0, string.concat("FAIL: ", label, " lltv is zero"));
        require(market.lastUpdate > 0, string.concat("FAIL: ", label, " market not initialized on-chain"));

        require(
            params.loanToken == expectedLoanToken,
            string.concat("FAIL: ", label, " loanToken != USDC constant")
        );
        require(
            params.collateralToken == expectedCollateralToken,
            string.concat("FAIL: ", label, " collateralToken != expected collateral constant")
        );

        console.log(string.concat("OK: ", label));
        console.logBytes32(marketId);
        console.log("  loanToken:", params.loanToken);
        console.log("  collateralToken:", params.collateralToken);
        console.log("  oracle:", params.oracle);
        console.log("  irm:", params.irm);
        console.log("  lltv:", params.lltv);
    }

    function _codeContainsSelector(address target, bytes4 selector) internal view returns (bool) {
        bytes memory code = target.code;
        if (code.length < 4) return false;

        bytes memory needle = abi.encodePacked(selector);
        for (uint256 i = 0; i + 4 <= code.length; i++) {
            bool matchAll = true;
            for (uint256 j = 0; j < 4; j++) {
                if (code[i + j] != needle[j]) {
                    matchAll = false;
                    break;
                }
            }
            if (matchAll) return true;
        }
        return false;
    }

    function _u8ToString(uint8 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint8 temp = value;
        uint8 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        temp = value;
        while (temp != 0) {
            digits--;
            buffer[digits] = bytes1(48 + (temp % 10));
            temp /= 10;
        }
        return string(buffer);
    }

    function _addressToString(address addr) internal pure returns (string memory) {
        return _toHexString(uint256(uint160(addr)), 20);
    }

    function _toHexString(uint256 value, uint256 length) internal pure returns (string memory) {
        bytes memory buffer = new bytes(2 * length + 2);
        buffer[0] = "0";
        buffer[1] = "x";
        for (uint256 i = 2 * length + 1; i > 1; i--) {
            buffer[i] = _HEX_SYMBOLS[value & 0xf];
            value >>= 4;
        }
        return string(buffer);
    }

    bytes16 internal constant _HEX_SYMBOLS = "0123456789abcdef";
}
