# Morpho Vault V2 API Reference (installed source only)

> **Source of truth:** `lib/vault-v2/src/` and `lib/vault-v2-deployment/` (Solidity only).  
> This document is the sole basis for future deployment scripts. No values are inferred from memory.

---

## 1. VaultV2Factory — `createVaultV2`

### Interface

```solidity
function createVaultV2(address owner, address asset, bytes32 salt) external returns (address newVaultV2);
```

- **File:** `lib/vault-v2/src/interfaces/IVaultV2Factory.sol:14`

### Implementation

```solidity
function createVaultV2(address owner, address asset, bytes32 salt) external returns (address) {
    address newVaultV2 = address(new VaultV2{salt: salt}(owner, asset));
    // ...
    return newVaultV2;
}
```

- **File:** `lib/vault-v2/src/VaultV2Factory.sol:13–20`

### Parameter order

| # | Name | Type | Role |
|---|------|------|------|
| 1 | `owner` | `address` | Initial vault owner (passed to `VaultV2` constructor) |
| 2 | `asset` | `address` | Underlying ERC-20 loan asset |
| 3 | `salt` | `bytes32` | CREATE2 salt for deterministic deployment |

Constructor invoked internally:

```solidity
constructor(address _owner, address _asset) {
    asset = _asset;
    owner = _owner;
    // ...
}
```

- **File:** `lib/vault-v2/src/VaultV2.sol:300–309`

---

## 2. VaultV2 — function signatures

Canonical declarations are in `lib/vault-v2/src/interfaces/IVaultV2.sol`. Implementations are in `lib/vault-v2/src/VaultV2.sol`.

### 2.1 Owner functions (not timelocked)

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `setOwner` | `function setOwner(address newOwner) external` | `IVaultV2.sol:57` | `VaultV2.sol:314–318` |
| `setCurator` | `function setCurator(address newCurator) external` | `IVaultV2.sol:58` | `VaultV2.sol:320–324` |
| `setIsSentinel` | `function setIsSentinel(address account, bool isSentinel) external` | `IVaultV2.sol:59` | `VaultV2.sol:326–330` |
| `setName` | `function setName(string memory newName) external` | `IVaultV2.sol:60` | `VaultV2.sol:332–336` |
| `setSymbol` | `function setSymbol(string memory newSymbol) external` | `IVaultV2.sol:61` | `VaultV2.sol:338–342` |

`setCurator` requires `msg.sender == owner`:

```solidity
function setCurator(address newCurator) external {
    require(msg.sender == owner, ErrorsLib.Unauthorized());
    curator = newCurator;
}
```

- **File:** `lib/vault-v2/src/VaultV2.sol:320–324`

### 2.2 Timelock queue / cancel

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `submit` | `function submit(bytes memory data) external` | `IVaultV2.sol:64` | `VaultV2.sol:348–359` |
| `revoke` | `function revoke(bytes memory data) external` | `IVaultV2.sol:65` | `VaultV2.sol:370–377` |

**There is no separate `execute` function.** Execution = calling the target function with the **exact same calldata** that was passed to `submit`. The internal `timelocked()` modifier performs the “execute” step:

```solidity
function timelocked() internal {
    bytes4 selector = bytes4(msg.data);
    require(executableAt[msg.data] != 0, ErrorsLib.DataNotTimelocked());
    require(block.timestamp >= executableAt[msg.data], ErrorsLib.TimelockNotExpired());
    require(!abdicated[selector], ErrorsLib.Abdicated());
    executableAt[msg.data] = 0;
    emit EventsLib.Accept(selector, msg.data);
}
```

- **File:** `lib/vault-v2/src/VaultV2.sol:361–368`

Typical pattern (from `lib/vault-v2-deployment/docs/build_own_script.md:86–116`, illustrating source behavior):

```solidity
vault.submit(abi.encodeCall(vault.setIsAllocator, (account, true)));
vault.setIsAllocator(account, true); // same calldata as submit — immediate when timelock[selector] == 0
```

### 2.3 Curator functions requested in spec

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `setIsAllocator` | `function setIsAllocator(address account, bool newIsAllocator) external` | `IVaultV2.sol:68` | `VaultV2.sol:381–385` |
| `setPerformanceFee` | `function setPerformanceFee(uint256 newPerformanceFee) external` | `IVaultV2.sol:79` | `VaultV2.sol:482–492` |
| `setPerformanceFeeRecipient` | `function setPerformanceFeeRecipient(address newPerformanceFeeRecipient) external` | `IVaultV2.sol:81` | `VaultV2.sol:506–514` |
| `setManagementFee` | `function setManagementFee(uint256 newManagementFee) external` | `IVaultV2.sol:80` | `VaultV2.sol:494–504` |
| `setManagementFeeRecipient` | `function setManagementFeeRecipient(address newManagementFeeRecipient) external` | `IVaultV2.sol:82` | `VaultV2.sol:516–524` |
| `setAdapterRegistry` | `function setAdapterRegistry(address newAdapterRegistry) external` | `IVaultV2.sol:73` | `VaultV2.sol:412–425` |

### 2.4 Cap functions

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `increaseAbsoluteCap` | `function increaseAbsoluteCap(bytes memory idData, uint256 newAbsoluteCap) external` | `IVaultV2.sol:83` | `VaultV2.sol:526–533` |
| `decreaseAbsoluteCap` | `function decreaseAbsoluteCap(bytes memory idData, uint256 newAbsoluteCap) external` | `IVaultV2.sol:84` | `VaultV2.sol:535–543` |
| `increaseRelativeCap` | `function increaseRelativeCap(bytes memory idData, uint256 newRelativeCap) external` | `IVaultV2.sol:85` | `VaultV2.sol:545–554` |
| `decreaseRelativeCap` | `function decreaseRelativeCap(bytes memory idData, uint256 newRelativeCap) external` | `IVaultV2.sol:86` | `VaultV2.sol:556–564` |

Cap id is `keccak256(idData)` (`VaultV2.sol:528`, `VaultV2.sol:547`).

**MorphoMarketV1AdapterV2 id encodings** (from adapter source):

```solidity
adapterId = keccak256(abi.encode("this", address(this)));           // constructor, line 78
ids_[1] = keccak256(abi.encode("collateralToken", marketParams.collateralToken)); // line 270
ids_[2] = keccak256(abi.encode("this/marketParams", address(this), marketParams)); // line 271
```

- **File:** `lib/vault-v2/src/adapters/MorphoMarketV1AdapterV2.sol:78, 267–272`

### 2.5 Timelock configuration — **`setTimelock` does not exist**

The vault exposes **`increaseTimelock`** and **`decreaseTimelock`**, not `setTimelock`:

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `increaseTimelock` | `function increaseTimelock(bytes4 selector, uint256 newDuration) external` | `IVaultV2.sol:76` | `VaultV2.sol:458–465` |
| `decreaseTimelock` | `function decreaseTimelock(bytes4 selector, uint256 newDuration) external` | `IVaultV2.sol:77` | `VaultV2.sol:467–474` |
| `abdicate` | `function abdicate(bytes4 selector) external` | `IVaultV2.sol:78` | `VaultV2.sol:476–480` |

Per-selector duration is stored in `mapping(bytes4 selector => uint256) public timelock` (`VaultV2.sol:243`).

View helpers:

```solidity
function timelock(bytes4 selector) external view returns (uint256);   // IVaultV2.sol:39
function executableAt(bytes memory data) external view returns (uint256); // IVaultV2.sol:41
function abdicated(bytes4 selector) external view returns (bool);   // IVaultV2.sol:40
```

### 2.6 Other curator / allocator functions (for deployment context)

| Function | Signature | Timelocked? | File |
|----------|-----------|-------------|------|
| `addAdapter` | `function addAdapter(address account) external` | Yes | `IVaultV2.sol:74`, `VaultV2.sol:427–438` |
| `removeAdapter` | `function removeAdapter(address account) external` | Yes | `IVaultV2.sol:75`, `VaultV2.sol:440–453` |
| `setForceDeallocatePenalty` | `function setForceDeallocatePenalty(address adapter, uint256 newForceDeallocatePenalty) external` | Yes | `IVaultV2.sol:88`, `VaultV2.sol:566–571` |
| `allocate` | `function allocate(address adapter, bytes memory data, uint256 assets) external` | **No** (allocator) | `IVaultV2.sol:91`, `VaultV2.sol:575–578` |
| `deallocate` | `function deallocate(address adapter, bytes memory data, uint256 assets) external` | **No** (allocator or sentinel) | `IVaultV2.sol:92`, `VaultV2.sol:602–605` |
| `setLiquidityAdapterAndData` | `function setLiquidityAdapterAndData(address newLiquidityAdapter, bytes memory newLiquidityData) external` | **No** (allocator) | `IVaultV2.sol:93`, `VaultV2.sol:628–633` |
| `setMaxRate` | `function setMaxRate(uint256 newMaxRate) external` | **No** (allocator) | `IVaultV2.sol:87`, `VaultV2.sol:635–644` |

---

## 3. MorphoMarketV1AdapterV2Factory — adapter creation

### Interface

```solidity
function createMorphoMarketV1AdapterV2(address parentVault) external returns (address);
```

- **File:** `lib/vault-v2/src/adapters/interfaces/IMorphoMarketV1AdapterV2Factory.sol:20`

### Implementation

```solidity
function createMorphoMarketV1AdapterV2(address parentVault) external returns (address) {
    address _morphoMarketV1AdapterV2 =
        address(new MorphoMarketV1AdapterV2{salt: bytes32(0)}(parentVault, morpho, adaptiveCurveIrm));
    morphoMarketV1AdapterV2[parentVault] = _morphoMarketV1AdapterV2;
    isMorphoMarketV1AdapterV2[_morphoMarketV1AdapterV2] = true;
    return _morphoMarketV1AdapterV2;
}
```

- **File:** `lib/vault-v2/src/adapters/MorphoMarketV1AdapterV2Factory.sol:30–37`

### Parameter order

| # | Name | Type | Role |
|---|------|------|------|
| 1 | `parentVault` | `address` | VaultV2 address this adapter serves |

Factory immutables set at construction: `morpho`, `adaptiveCurveIrm` (`MorphoMarketV1AdapterV2Factory.sol:12–13, 22–25`).

---

## 4. Timelock vs immediate execution

### 4.1 Default state at vault creation

```solidity
/// @dev At creation, all settings are set to their default values. Notably, timelocks are zero which is useful to set
/// up the vault quickly.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:187–188`

When `timelock[selector] == 0`, `submit(data)` sets `executableAt[data] = block.timestamp + 0`, so the matching call can execute in the **same block**.

### 4.2 How submit schedules execution

```solidity
function submit(bytes calldata data) external {
    require(msg.sender == curator, ErrorsLib.Unauthorized());
    require(executableAt[data] == 0, ErrorsLib.DataAlreadyPending());
    bytes4 selector = bytes4(data);
    uint256 _timelock =
        selector == IVaultV2.decreaseTimelock.selector ? timelock[bytes4(data[4:8])] : timelock[selector];
    executableAt[data] = block.timestamp + _timelock;
}
```

- **File:** `lib/vault-v2/src/VaultV2.sol:348–358`

Only **`curator`** may `submit` (`VaultV2.sol:349`). **`revoke`** may be called by curator **or** sentinel (`VaultV2.sol:371`).

### 4.3 VaultV2 — timelocked curator functions

All of the following call `timelocked()` at entry (must be preceded by matching `submit` unless executing a previously submitted payload):

| Function | `timelocked()` call site |
|----------|--------------------------|
| `setIsAllocator` | `VaultV2.sol:382` |
| `setReceiveSharesGate` | `VaultV2.sol:388` |
| `setSendSharesGate` | `VaultV2.sol:394` |
| `setReceiveAssetsGate` | `VaultV2.sol:400` |
| `setSendAssetsGate` | `VaultV2.sol:406` |
| `setAdapterRegistry` | `VaultV2.sol:413` |
| `addAdapter` | `VaultV2.sol:428` |
| `removeAdapter` | `VaultV2.sol:441` |
| `increaseTimelock` | `VaultV2.sol:459` |
| `decreaseTimelock` | `VaultV2.sol:468` |
| `abdicate` | `VaultV2.sol:477` |
| `setPerformanceFee` | `VaultV2.sol:483` |
| `setManagementFee` | `VaultV2.sol:495` |
| `setPerformanceFeeRecipient` | `VaultV2.sol:507` |
| `setManagementFeeRecipient` | `VaultV2.sol:517` |
| `increaseAbsoluteCap` | `VaultV2.sol:527` |
| `increaseRelativeCap` | `VaultV2.sol:546` |
| `setForceDeallocatePenalty` | `VaultV2.sol:567` |

Role comment:

```solidity
/// @dev The curator cannot do actions that can directly hurt depositors without going through a timelock.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:174`

### 4.4 VaultV2 — immediate risk-reduction (no `timelocked()`)

| Function | Auth | Evidence |
|----------|------|----------|
| `decreaseAbsoluteCap` | `curator` **or** `sentinel` | `VaultV2.sol:535–543` (no `timelocked()`) |
| `decreaseRelativeCap` | `curator` **or** `sentinel` | `VaultV2.sol:556–564` (no `timelocked()`) |

### 4.5 VaultV2 — owner functions (immediate, owner auth)

`setOwner`, `setCurator`, `setIsSentinel`, `setName`, `setSymbol` — require `msg.sender == owner`, no `timelocked()` (`VaultV2.sol:314–342`).

### 4.6 VaultV2 — allocator functions (immediate, no timelock)

```solidity
/// @dev Allocators can move funds between markets in the boundaries set by caps without going through timelocks.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:175–177`

| Function | Auth | File |
|----------|------|------|
| `allocate` | `isAllocator[msg.sender]` | `VaultV2.sol:575–577` |
| `deallocate` | `isAllocator` **or** `isSentinel` | `VaultV2.sol:602–604` |
| `setLiquidityAdapterAndData` | `isAllocator[msg.sender]` | `VaultV2.sol:628–629` |
| `setMaxRate` | `isAllocator[msg.sender]` | `VaultV2.sol:635–636` |

### 4.7 MorphoMarketV1AdapterV2 — timelock system

Adapter uses the same submit → call pattern (`MorphoMarketV1AdapterV2.sol:32–34`, `88–109`).

**Timelocked** (call `timelocked()`):

| Function | File |
|----------|------|
| `increaseTimelock` | `MorphoMarketV1AdapterV2.sol:128–135` |
| `decreaseTimelock` | `MorphoMarketV1AdapterV2.sol:137–144` |
| `abdicate` | `MorphoMarketV1AdapterV2.sol:148–152` |
| `setSkimRecipient` | `MorphoMarketV1AdapterV2.sol:154–158` |
| `burnShares` | `MorphoMarketV1AdapterV2.sol:161–166` |

**Immediate:**

| Function | Auth | File |
|----------|------|------|
| `allocate` / `deallocate` | `msg.sender == parentVault` | `MorphoMarketV1AdapterV2.sol:182`, `211` |
| `skim` | `msg.sender == skimRecipient` | `MorphoMarketV1AdapterV2.sol:172–173` |

Adapter `submit` requires vault curator: `require(msg.sender == IVaultV2(parentVault).curator(), Unauthorized());` (`MorphoMarketV1AdapterV2.sol:89`).

---

## 5. Fee and cap units

### 5.1 Fees — **WAD (`1e18`), not bps**

Constants:

```solidity
uint256 constant WAD = 1e18;
uint256 constant MAX_PERFORMANCE_FEE = 0.5e18; // 50%
uint256 constant MAX_MANAGEMENT_FEE = 0.05e18 / uint256(365 days); // 5%
```

- **File:** `lib/vault-v2/src/libraries/ConstantsLib.sol:5, 10–11`

Explicit unit comment:

```solidity
/// FEES
/// @dev Fees unit is WAD.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:168–169`

**Performance fee** — fraction of interest, WAD-scaled:

```solidity
uint256 performanceFeeAssets = interest > 0 && performanceFee > 0 && canReceiveShares(performanceFeeRecipient)
    ? interest.mulDivDown(performanceFee, WAD)
    : 0;
```

- **File:** `lib/vault-v2/src/VaultV2.sol:676–678`

Validation on set:

```solidity
require(newPerformanceFee <= MAX_PERFORMANCE_FEE, ErrorsLib.FeeTooHigh());
```

- **File:** `lib/vault-v2/src/VaultV2.sol:484`

| Fee | Unit | Max (source) | Example |
|-----|------|--------------|---------|
| Performance | WAD share of **interest** | `0.5e18` = 50% | `0.1e18` = 10% |
| Management | WAD **per-second** rate on `newTotalAssets` | `0.05e18 / 365 days` ≈ 5% APR cap | see accrual below |

Management fee accrual:

```solidity
uint256 managementFeeAssets = elapsed > 0 && managementFee > 0 && canReceiveShares(managementFeeRecipient)
    ? (newTotalAssets * elapsed).mulDivDown(managementFee, WAD)
    : 0;
```

- **File:** `lib/vault-v2/src/VaultV2.sol:681–683`

**Not bps:** nowhere in `ConstantsLib.sol` or fee logic is a `10000` denominator used; all fee math divides by `WAD`.

### 5.2 Caps

**Absolute cap** — underlying **loan asset base units** (same decimals as vault `asset`):

```solidity
require(_caps.allocation <= _caps.absoluteCap, ErrorsLib.AbsoluteCapExceeded());
```

- **File:** `lib/vault-v2/src/VaultV2.sol:592–593`

Stored as `uint128` (`Caps` struct, `IVaultV2.sol:10`; written in `VaultV2.sol:531`).

**Relative cap** — **WAD** (1e18 = 100%):

```solidity
/// @dev The relative cap unit is WAD.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:58`

```solidity
require(newRelativeCap <= WAD, ErrorsLib.RelativeCapAboveOne());
```

- **File:** `lib/vault-v2/src/VaultV2.sol:548`

Enforcement on allocate:

```solidity
require(
    _caps.relativeCap == WAD || _caps.allocation <= firstTotalAssets.mulDivDown(_caps.relativeCap, WAD),
    ErrorsLib.RelativeCapExceeded()
);
```

- **File:** `lib/vault-v2/src/VaultV2.sol:594–597`

| Cap type | Unit | 100% value | Source |
|----------|------|------------|--------|
| `absoluteCap` | Loan token base units | N/A (absolute amount) | `VaultV2.sol:50–58`, `592–593` |
| `relativeCap` | WAD | `1e18` | `VaultV2.sol:58`, `548`, `594–597` |
| `allocation` | Loan token base units | tracked per `id` | `VaultV2.sol:588–590` |

---

## 6. Quick reference — submit / execute workflow

```
1. curator calls vault.submit(abi.encodeCall(vault.FUNC, (...args)))
   → executableAt[that exact calldata] = block.timestamp + timelock[FUNC.selector]

2. After timelock expires (or immediately if timelock == 0):
   curator calls vault.FUNC(...args)  // MUST match submitted calldata byte-for-byte
   → timelocked() clears executableAt[msg.data], emits Accept
```

- Submit: `VaultV2.sol:348–359`
- Execute semantics: `VaultV2.sol:361–368`
- Deployment tutorial confirmation: `lib/vault-v2-deployment/docs/build_own_script.md:105–116`

---

## 8. Seed / dead deposit (inflation protection)

VaultV2 documents virtual-asset offset and optional seeding:

```solidity
/// inflation attacks, the vault might need to be seeded with an initial deposit.
```

- **File:** `lib/vault-v2/src/VaultV2.sol:41-42`

Morpho official deployment script (`lib/vault-v2-deployment/script/DeployVaultV2WithMarketAdapter.s.sol`):

| Asset decimals | Dead deposit (base units) | Lines |
|----------------|---------------------------|-------|
| `>= 10` | `1e9` | `:60` |
| `<= 9` (incl. USDC 6) | `1e12` | `:61` |

Vault seed: `vault.deposit(depositAmount, address(0xdead))` — `:525-541`  
Market seed: `IMorpho.supply(..., address(0xdead), hex"")` — `:607-608`

**DAM policy:** `DamVaultConfig.MAX_SEED_DEPOSIT = 100e6` (100 USDC at 6 decimals) — product cap on seed size; validate before deploy.

---

## 9. Files indexed

| Path | Role |
|------|------|
| `lib/vault-v2/src/interfaces/IVaultV2.sol` | All vault external signatures |
| `lib/vault-v2/src/interfaces/IVaultV2Factory.sol` | Factory interface |
| `lib/vault-v2/src/VaultV2.sol` | Implementation, timelock logic, fees, caps |
| `lib/vault-v2/src/VaultV2Factory.sol` | `createVaultV2` |
| `lib/vault-v2/src/libraries/ConstantsLib.sol` | `WAD`, fee ceilings |
| `lib/vault-v2/src/adapters/interfaces/IMorphoMarketV1AdapterV2Factory.sol` | Adapter factory interface |
| `lib/vault-v2/src/adapters/MorphoMarketV1AdapterV2Factory.sol` | Adapter factory implementation |
| `lib/vault-v2/src/adapters/MorphoMarketV1AdapterV2.sol` | Adapter timelocks, cap id encodings |
| `lib/vault-v2-deployment/docs/build_own_script.md` | Submit-then-call deployment pattern (tutorial) |

---

## 10. View reads (frontend / monitoring)

> **Pinned commits (installed `lib/`):**
> - vault-v2: `549b113106e505b83952c7b296622534338d5f92`
> - morpho-blue: `cf3f0ce68db99421bcd808d505cfe49d61f4eaa0`

### 10.1 Cap enforcement vs UI utilization

On `allocate`, the vault compares **`caps[id].allocation`** (not `expectedSupplyAssets`) against caps:

```solidity
require(_caps.allocation <= _caps.absoluteCap, ErrorsLib.AbsoluteCapExceeded());
require(
    _caps.relativeCap == WAD || _caps.allocation <= firstTotalAssets.mulDivDown(_caps.relativeCap, WAD),
    ErrorsLib.RelativeCapExceeded()
);
```

- **File:** `lib/vault-v2/src/VaultV2.sol:592–597`
- **Relative cap base:** `firstTotalAssets` (transient, per-tx). Read-only UI uses `totalAssets()` as approximation for binding-cap display.
- **Caps can be exceeded off-chain** via interest/donations (`VaultV2.sol:56–57`); UI may show utilization > 100%.

| UI field | On-chain read | Compared in source |
|----------|---------------|-------------------|
| Allocated (display) | `adapter.expectedSupplyAssets(marketId)` | Share-price-adjusted exposure |
| Cap utilization numerator | `vault.allocation(id)` | `VaultV2.sol:593, 595` |
| Binding cap | `min(absoluteCap, totalAssets × relativeCap / WAD)` when `relativeCap < WAD`; else `absoluteCap` | `VaultV2.sol:593–596`, `ConstantsLib.sol:5` (`WAD = 1e18`) |

### 10.2 Market cap id encoding

Per-market cap/allocation id (must match `web/src/lib/vaultIds.ts` `marketCapId`):

```solidity
keccak256(abi.encode("this/marketParams", address(this), marketParams))
```

- **Adapter ids array:** `MorphoMarketV1AdapterV2.sol:271`
- **Adapter `allocation(marketParams)` delegate:** `MorphoMarketV1AdapterV2.sol:262–263` → `IVaultV2(parentVault).allocation(id)`

Full id set returned on allocate/deallocate (`MorphoMarketV1AdapterV2.sol:267–272`):

| Index | Preimage |
|-------|----------|
| 0 | `keccak256(abi.encode("this", address(adapter)))` — `MorphoMarketV1AdapterV2.sol:78, 269` |
| 1 | `keccak256(abi.encode("collateralToken", collateralToken))` — `:270` |
| 2 | `keccak256(abi.encode("this/marketParams", address(adapter), marketParams))` — `:271` |

### 10.3 VaultV2 view functions

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `totalAssets` | `function totalAssets() external view returns (uint256)` | `IERC4626.sol:9` | `VaultV2.sol:260–263` |
| `adaptersLength` | `function adaptersLength() external view returns (uint256)` | `IVaultV2.sol:31` | `VaultV2.sol:256–258` |
| `adapters` | `function adapters(uint256 index) external view returns (address)` | `IVaultV2.sol:30` | `VaultV2.sol:252–254` |
| `allocation` | `function allocation(bytes32 id) external view returns (uint256)` | `IVaultV2.sol:33` | `VaultV2.sol:278–280` |
| `absoluteCap` | `function absoluteCap(bytes32 id) external view returns (uint256)` | `IVaultV2.sol:34` | `VaultV2.sol:270–272` |
| `relativeCap` | `function relativeCap(bytes32 id) external view returns (uint256)` | `IVaultV2.sol:35` | `VaultV2.sol:274–276` |

### 10.4 MorphoMarketV1AdapterV2 view functions

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `expectedSupplyAssets` | `function expectedSupplyAssets(bytes32 marketId) external view returns (uint256)` | `IMorphoMarketV1AdapterV2.sol:50` | `MorphoMarketV1AdapterV2.sol:250–258` |

### 10.5 Morpho Blue view functions

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `idToMarketParams` | `function idToMarketParams(Id id) external view returns (MarketParams memory)` | `IMorpho.sol:354` | `Morpho.sol` (morpho-blue) |
| `market` | `function market(Id id) external view returns (Market memory)` | `IMorpho.sol:349` | `Morpho.sol` (morpho-blue) |

`idToMarketParams` declaration: `lib/vault-v2/lib/morpho-blue/src/interfaces/IMorpho.sol:328–354`  
`market` declaration: `IMorpho.sol:313–349`

### 10.6 Adapter factory lookup

| Function | Signature | Interface | Implementation |
|----------|-----------|-----------|----------------|
| `morphoMarketV1AdapterV2` | `function morphoMarketV1AdapterV2(address parentVault) external view returns (address)` | `IMorphoMarketV1AdapterV2Factory.sol:19` | `MorphoMarketV1AdapterV2Factory.sol:26–28` |

---

## 11. Oracle reads (frontend / monitoring)

> **Pinned commits (installed `lib/`):**
> - morpho-blue: `cf3f0ce68db99421bcd808d505cfe49d61f4eaa0`
>
> **Cast verification (Base mainnet):**
> - **block:** `48083164` (`cast --block 48083164`)
> - **timestamp:** `1782955675` (chain time at block 48083164 — label separately from block height)
> - MorphoChainlinkOracleV2 getters below are **cast-verified, not vendored** in `contracts/lib/`.
>   They are **not a Morpho-guaranteed interface** — availability depends on the deployed oracle implementation.

### 11.1 Market oracle address

| Read | Signature | Source |
|------|-----------|--------|
| `idToMarketParams` | `function idToMarketParams(Id id) external view returns (MarketParams memory)` | `IMorpho.sol:354` · morpho-blue `cf3f0ce…` |

`MarketParams.oracle` is the Morpho market oracle (`params.oracle`). Read via Batch A; do **not** use config addresses as source of truth.

### 11.2 IOracle — Morpho market oracle (`params.oracle`)

| Read | Signature | Source |
|------|-----------|--------|
| `price` | `function price() external view returns (uint256)` | `IOracle.sol:14` · `lib/vault-v2/lib/morpho-blue/src/interfaces/IOracle.sol` |

Price scale (normalization exponent):

```text
scaleExp = 36 + loanTokenDecimals − collateralTokenDecimals
```

- **File:** `IOracle.sol:11–13`
- Display: `dnum` format `[price, scaleExp]` — no `oracle.decimals()` (function does not exist).

**Cast at block 48083164:**

| Market | `params.oracle` | `price()` (raw) |
|--------|-----------------|-----------------|
| cbBTC / USDC | `0x663BECd10daE6C4A3Dcd89F1d76c1174199639B9` | `599495765056600000000000000000000000000` |
| wstETH / USDC | `0x957e76d8f2D3ab0B4f342cd5f4b03A6f6eF2ce5F` | `1993945517659620403456515215` |

Basescan (implementation, verified): [cbBTC oracle](https://basescan.org/address/0x663BECd10daE6C4A3Dcd89F1d76c1174199639B9) · [wstETH oracle](https://basescan.org/address/0x957e76d8f2D3ab0B4f342cd5f4b03A6f6eF2ce5F)

**Staleness:** `params.oracle` does **not** expose `latestRoundData()` or any timestamp (reverts at block 48083164).

### 11.3 MorphoChainlinkOracleV2 feed discovery (cast-verified, not vendored)

Optional getters on **`params.oracle`** when implementation is `MorphoChainlinkOracleV2`. ABI in `web/src/abis/morphoChainlinkOracleV2.ts`.

| Read | Signature | Cast @ block 48083164 |
|------|-----------|------------------------|
| `BASE_FEED_1` | `function BASE_FEED_1() external view returns (address)` | cbBTC oracle → `0x64c911996D3c6aC71f9b455B1E8E7266BcbD848F` |
| `BASE_FEED_2` | `function BASE_FEED_2() external view returns (address)` | cbBTC oracle → `0x0` |
| `QUOTE_FEED_1` | `function QUOTE_FEED_1() external view returns (address)` | cbBTC oracle → `0x0` |
| `QUOTE_FEED_2` | `function QUOTE_FEED_2() external view returns (address)` | cbBTC oracle → `0x0` |

wstETH oracle @ block 48083164: `BASE_FEED_1` `0xa669…4380`, `BASE_FEED_2` `0x7104…Bb70`, `QUOTE_FEED_1` `0x7e86…bc6B`, `QUOTE_FEED_2` `0x0`.

If all four getters revert → freshness **"not exposed"** (different oracle type). Non-zero feed addresses → Chainlink reads below.

### 11.4 Chainlink AggregatorV3 (underlying feeds)

| Read | Signature | ABI file |
|------|-----------|----------|
| `latestRoundData` | `(uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)` | `web/src/abis/chainlinkOracle.ts` |
| `decimals` | `function decimals() external view returns (uint8)` | `web/src/abis/chainlinkOracle.ts` |
| `description` | `function description() external view returns (string)` | `web/src/abis/chainlinkOracle.ts` |

**Freshness age (UI):** `ageSec = block.timestamp − updatedAt` where `block.timestamp` comes from latest Base block (`useBlock`), **not** `Date.now()`.

**Heartbeat SLA:** configured per feed address in `web/src/config/markets.ts` (`chainlinkFeedHeartbeats`) with `sourceUrl` comment — never hardcoded in hook.

### 11.5 Token decimals (price normalization inputs)

| Read | Signature | Source |
|------|-----------|--------|
| `decimals` | `function decimals() external view returns (uint8)` | `IERC20.sol` · `web/src/abis/erc20.ts` |

Read `loanToken` and `collateralToken` decimals from Batch B (`idToMarketParams` addresses).

---

## 12. Governance & abdication reads (frontend / monitoring)

> **Pinned commit:** vault-v2 `549b113106e505b83952c7b296622534338d5f92` · morpho-blue `cf3f0ce…`

### 12.1 Abdication

| Read | Signature | Source |
|------|-----------|--------|
| `abdicated` | `function abdicated(bytes4 selector) external view returns (bool)` | `IVaultV2.sol:40` · `VaultV2.sol:244` |

Gate selectors (expected `true` after A-plan deploy): see `web/src/config/gates.ts` (`GATE_ABDICATION_ENTRIES`), derived via `toFunctionSelector` from `IVaultV2.sol:69–73`.

Fee selectors (expected `false`): `setPerformanceFee`, `setManagementFee` — `IVaultV2.sol:79–80`.

**UI claim limit:** “Gates permanently locked ✓” means only that 5 gate selectors return `abdicated=true`. It does not prove absence of other privileged paths.

### 12.2 Governance & gates

| Read | Signature | Source |
|------|-----------|--------|
| `owner` | `function owner()` (via vault public `owner`) | `IVaultV2.sol:57` |
| `curator` | `function curator()` | `IVaultV2.sol:58` |
| `adapterRegistry` | `function adapterRegistry()` | `IVaultV2.sol:73` (setter); view on `VaultV2` |
| `receiveSharesGate` | `function receiveSharesGate() external view returns (address)` | `IVaultV2.sol:69` |
| `sendSharesGate` | `function sendSharesGate() external view returns (address)` | `IVaultV2.sol:70` |
| `receiveAssetsGate` | `function receiveAssetsGate() external view returns (address)` | `IVaultV2.sol:71` |
| `sendAssetsGate` | `function sendAssetsGate() external view returns (address)` | `IVaultV2.sol:72` |

### 12.3 Fees

| Read | Signature | Unit | Source |
|------|-----------|------|--------|
| `performanceFee` | `function performanceFee() external view returns (uint96)` | WAD share of interest | `IVaultV2.sol:42` · §5.1 |
| `managementFee` | `function managementFee() external view returns (uint96)` | WAD per-second on `totalAssets` | `IVaultV2.sol:44` · `VaultV2.sol:681–683` |
| `performanceFeeRecipient` | `function performanceFeeRecipient() external view returns (address)` | — | `IVaultV2.sol:43` |
| `managementFeeRecipient` | `function managementFeeRecipient() external view returns (address)` | — | `IVaultV2.sol:45` |
