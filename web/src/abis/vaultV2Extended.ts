/** IERC4626 deposit — write path kept separate from read-only vaultV2 ABI. */
export const vaultV2WriteAbi = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "assets", type: "uint256" },
      { name: "onBehalf", type: "address" },
    ],
    outputs: [{ type: "uint256" }],
  },
] as const;

/** IVaultV2.sol:69–80 selector bytes4 values (for abdication panel, later phase). */
export const vaultAbdicationChecks = [
  { name: "setAdapterRegistry", selector: "0x5b34b823" as const, expected: true },
  { name: "setReceiveSharesGate", selector: "0x2cb19f98" as const, expected: true },
  { name: "setSendSharesGate", selector: "0xc21ad028" as const, expected: true },
  { name: "setReceiveAssetsGate", selector: "0x04dbf0ce" as const, expected: true },
  { name: "setSendAssetsGate", selector: "0x871c979c" as const, expected: true },
  { name: "setPerformanceFee", selector: "0x70897b23" as const, expected: false },
  { name: "setManagementFee", selector: "0xfe56e232" as const, expected: false },
] as const;

/** Extended read ABI for future dashboard panels (allocation, gates, adapters). */
export const vaultV2ExtendedReadAbi = [
  {
    type: "function",
    name: "adapters",
    stateMutability: "view",
    inputs: [{ name: "index", type: "uint256" }],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "adaptersLength",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "allocation",
    stateMutability: "view",
    inputs: [{ name: "id", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "absoluteCap",
    stateMutability: "view",
    inputs: [{ name: "id", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "relativeCap",
    stateMutability: "view",
    inputs: [{ name: "id", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "receiveSharesGate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "sendSharesGate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "receiveAssetsGate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "sendAssetsGate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "managementFeeRecipient",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
] as const;
