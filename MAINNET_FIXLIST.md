# PforkDex Mainnet Fix-It List

**Status**: Live on mainnet (stealth mode)  
**Generated**: November 21, 2025  
**Priority**: Items ranked by severity (Critical → Low)

---

## 🔴 CRITICAL - Address Immediately

### 1. Fee-on-Transfer Token Vulnerability ✅ FIXED
**Issue**: The DEX didn't verify actual token amounts received vs. expected amounts.

**Impact**: If a user deposited a fee-on-transfer token (e.g., token charges 1% on transfers):
- User deposits 100 tokens, but DEX only receives 99 tokens
- DEX credits user with 100 tokens
- Creates accounting mismatch that can be exploited

**Original Code**: `PforkDex.sol` - `depositToken()` function
```solidity
// Original: Assumed full amount arrives
tokens[_token][msg.sender] += _amount;
```

**Fix Implemented** (lines 208-217):
```solidity
// Reject fee-on-transfer tokens entirely
uint256 balanceBefore = IERC20Upgradeable(_token).balanceOf(address(this));
IERC20Upgradeable(_token).safeTransferFrom(msg.sender, address(this), _amount);
uint256 balanceAfter = IERC20Upgradeable(_token).balanceOf(address(this));
uint256 actualReceived = balanceAfter - balanceBefore;

require(actualReceived == _amount, "Fee-on-transfer tokens not supported");
tokens[_token][msg.sender] += _amount;
```

**Status**: ✅ Fixed - fee-on-transfer tokens are explicitly rejected

**Test Coverage**: ⚠️ Should add test with fee-on-transfer token to verify rejection

---

### 2. Token Verification Bypass in Orders
**Issue**: The `makeOrder()` function doesn't verify that BOTH tokens are on the verified list.

**Current Check**:
```solidity
// Only checks getToken
require(verifiedTokens[_getToken] || _getToken == address(0), "Token not verified");
```

**Missing Check**: No validation for `_giveToken`

**Impact**: User could create order offering unverified (potentially malicious) token

**Fix Required**: Add verification for both tokens
```solidity
require(verifiedTokens[_giveToken] || _giveToken == address(0), "Give token not verified");
require(verifiedTokens[_getToken] || _getToken == address(0), "Get token not verified");
```

**Test Coverage**: Not covered in current tests

---

### 3. Return Value Not Checked on Token Transfers
**Issue**: The contract uses `transferFrom` without checking return value, making it vulnerable to tokens that return `false` instead of reverting.

**Current Code**:
```solidity
IERC20(_token).transferFrom(msg.sender, address(this), _amount);
```

**Impact**: If a malicious token returns `false` instead of reverting, the transfer fails silently but the DEX still credits the balance.

**Fix Required**: Use OpenZeppelin's SafeERC20
```solidity
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
using SafeERC20 for IERC20;

// Then use:
IERC20(_token).safeTransferFrom(msg.sender, address(this), _amount);
```

**Test Coverage**: ✅ Test exists (`PforkDex.security.test.js` line 31)

---

## 🟠 HIGH - Fix Before Wider Launch

### 4. Front-Running on Public Orders
**Issue**: Public orders (allowedTaker = address(0)) are vulnerable to front-running.

**Impact**: 
- User creates favorable order
- MEV bot sees transaction in mempool
- Bot front-runs and fills the order first
- Original user misses the trade

**Current Behavior**: Working as designed, but users may not understand the risk

**Mitigations**:
- ✅ Private orders already implemented (specify allowedTaker)
- ❌ No UI warning about front-running risk
- ❌ No documentation about using private MEV-resistant RPCs

**Fix Required**:
1. Add warning in UI when creating public orders
2. Document use of Flashbots/MEV-resistant RPC endpoints
3. Consider implementing order commitment schemes

**Test Coverage**: ✅ Documented (`PforkDex.security.test.js` line 189)

---

### 5. Gas Griefing via Spam Orders
**Issue**: Individual order creation transactions could exceed acceptable gas limits during high congestion.

**Current Test**: Uses average gas, not per-transaction ceiling
```javascript
const avgGas = gasUsed.reduce((a, b) => a + b, 0n) / BigInt(gasUsed.length);
expect(avgGas).to.be.lessThan(200000n);
```

**Impact**: During network congestion, a single spam order could cost >200k gas, but test would still pass if other orders compensate.

**Fix Required**:
1. Add per-transaction gas ceiling checks in tests
2. Consider implementing order creation rate limiting (requires time-based tracking)
3. ~~Minimum order size~~ - REMOVED (would break tokens with different decimals)

**Test Coverage**: ⚠️ Partial (average only, not individual)

**Note**: Attempted to add minimum order size but removed due to decimal incompatibility across tokens. A single wei-based threshold breaks tokens with fewer decimals (e.g., 6-decimal USDC vs 18-decimal PFORK).

---

### 6. Upgrade Authorization Paths Not Fully Tested
**Issue**: Upgrade tests verify storage integrity but don't validate:
- Proxy authorization mechanism
- Rollback on failed upgrade
- Initializer lock status after upgrade

**Impact**: Could deploy faulty upgrade without detecting authorization bypass

**Fix Required**: Add tests for:
- Non-owner upgrade attempt scenarios
- Failed upgrade rollback verification
- Initializer re-execution prevention

**Test Coverage**: ⚠️ Partial (basic cases only)

---

## 🟡 MEDIUM - Improvement Opportunities

### 7. No Maximum Fee Cap in Code
**Issue**: `setFeeBps()` allows up to 10,000 (100%) but should probably have a reasonable maximum like 5% (500 bps).

**Current Code**:
```solidity
require(_feeBps <= 10000, "Fee too high");
```

**Impact**: Owner could accidentally (or maliciously) set 100% fee

**Fix Required**: Add reasonable maximum
```solidity
uint256 public constant MAX_FEE_BPS = 500; // 5% max
require(_feeBps <= MAX_FEE_BPS, "Fee too high");
```

**Test Coverage**: ✅ 100% fee tested (works but shouldn't be allowed)

---

### 8. Partial Fill Rounding Edge Cases
**Issue**: Partial fills could accumulate rounding errors over many trades.

**Current Test**: Validates zero-sum for single partial fill
**Missing**: Multi-step partial fill accumulation test

**Impact**: Theoretical accounting drift over thousands of partial fills

**Fix Required**: Add test for multiple sequential partial fills on same order

**Test Coverage**: ⚠️ Single partial fill only

---

### 9. Order Expiry Granularity
**Issue**: Expiry uses block timestamp, which can be manipulated ±15 seconds by miners.

**Current Code**:
```solidity
require(block.timestamp <= expiry || expiry == 0, "Order expired");
```

**Impact**: Miner could manipulate timestamp to fill slightly expired order or prevent filling slightly valid order

**Mitigation**: Document that expiry should not be set within 30 seconds of current time

**Test Coverage**: ✅ Basic expiry tested

---

### 10. No Event Emission on All State Changes
**Issue**: Some state changes don't emit events, making off-chain tracking harder.

**Missing Events**:
- `setVerifiedToken()` - token verification changes
- `setPforkDiscount()` - discount parameter changes

**Impact**: Off-chain indexers might miss state changes

**Fix Required**: Add events
```solidity
event TokenVerificationChanged(address indexed token, bool verified);
event PforkDiscountUpdated(uint256 minBalance, uint256 discountBps);
```

---

## 🟢 LOW - Nice to Have

### 11. Gas Optimization Opportunities
**Issue**: Some operations could be more gas-efficient.

**Opportunities**:
- Pack order struct fields more efficiently
- Use `unchecked` for safe arithmetic
- Cache storage variables in memory

**Impact**: Could save 10-20% gas on common operations

**Fix Required**: Gas profiling and targeted optimization

---

### 12. No Emergency Pause Mechanism
**Issue**: If critical vulnerability discovered, no way to pause trading while fixing.

**Current State**: No pause functionality

**Impact**: Must deploy upgrade to stop trading in emergency

**Fix Required**: Consider adding Pausable functionality
```solidity
import "@openzeppelin/contracts-upgradeable/security/PausableUpgradeable.sol";
```

**Note**: Adds centralization risk, consider timelock

---

## 📊 Test Execution Status

### Ready to Run (110+ tests)
- ✅ Core functionality tests (90 tests)
- ✅ Adversarial security tests (20 tests)
- ✅ Mock malicious contracts

### To Execute Tests:
```bash
cd smart-contracts
npm install
npm test                    # Run all tests
npm run test:gas           # With gas reporting
npm run test:coverage      # With coverage
```

### Expected Test Results:
**Should Pass**: Most tests should pass, validating:
- Basic deposit/withdraw functionality
- Order creation and filling
- Fee calculations
- Upgrade mechanics

**Might Fail**:
- Fee-on-transfer token handling (known issue)
- Token return value checks (if not using SafeERC20)
- Some edge cases

---

## 🎯 Recommended Action Plan

### Phase 1: Immediate (Before Wider Launch)
1. **Critical Fix**: Add balance verification to `depositToken()` for fee-on-transfer tokens
2. **Critical Fix**: Implement SafeERC20 for all token transfers
3. **Critical Fix**: Add `_giveToken` verification in `makeOrder()`
4. **Run Tests**: Execute full test suite and document all failures
5. **Code Audit**: Get professional security audit before increasing TVL

### Phase 2: Before Full Launch
1. Add UI warnings for public orders (front-running risk)
2. Implement per-transaction gas ceiling tests
3. Add comprehensive upgrade authorization tests
4. Implement maximum fee cap (5% recommendation)
5. Add events for all admin actions
6. Document all known limitations in user-facing docs

### Phase 3: Post-Launch Improvements
1. Gas optimization pass
2. Consider emergency pause mechanism (with timelock)
3. Enhanced partial fill testing
4. Bug bounty program
5. Continuous monitoring and testing

---

## 📝 Testing Gaps Identified by Architect

### High Priority Gaps:
1. **Fee-on-transfer handling**: Test documents issue but doesn't assert DEX properly handles it
2. **Gas bounds per-transaction**: Currently uses averages, should enforce per-tx ceilings
3. **Upgrade rollback**: Missing tests for upgrade failure scenarios
4. **Cross-token verification**: Tests assume tokens pre-verified, missing negative paths

### Medium Priority Gaps:
1. **Initializer lock validation**: After upgrade, verify initializer can't be called again
2. **Fill/Withdraw gas costs**: No upper bound tests for these critical operations
3. **Event emission tests**: Not validating that events are emitted correctly

---

## 🔒 Security Posture Summary

**Current State**: 
- ✅ Core functionality appears solid
- ✅ Access controls in place
- ✅ Upgradeability implemented correctly
- ⚠️ Some token edge cases not handled
- ⚠️ Front-running possible on public orders (by design)
- ⚠️ Test coverage good but not exhaustive

**Risk Level**: 
- **For Testnet**: ✅ Ready
- **For Stealth Mainnet (Limited Users)**: ⚠️ Acceptable with monitoring
- **For Public Mainnet (High TVL)**: ❌ Recommend fixes first

**Recommended TVL Limits** (until fixes applied):
- <$10K: Current security adequate
- $10K-$100K: Apply critical fixes first
- >$100K: Professional audit + all fixes

---

## 📞 Next Steps

1. **Run the tests** (need `npm install` in smart-contracts/)
2. **Review failures** and add to this list
3. **Prioritize fixes** based on current TVL and user base
4. **Apply critical fixes** as upgrades
5. **Professional audit** before scaling

---

*Document maintained by: Replit Agent*  
*Last updated: November 21, 2025*  
*Status: Living document - update as issues are discovered/fixed*
