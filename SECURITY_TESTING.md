# PforkDex Security Testing Guide

## Overview

This document provides comprehensive security testing procedures for the PforkDex smart contract and frontend application.

## Smart Contract Security Testing

### 1. Access Control Tests

#### Owner-Only Functions
```javascript
// Test unauthorized fee account change
await expect(dex.connect(attacker).setFeeAccount(attacker.address))
  .to.be.reverted;

// Test unauthorized fee update
await expect(dex.connect(attacker).setFeeBps(100))
  .to.be.reverted;

// Test unauthorized token verification
await expect(dex.connect(attacker).setVerifiedToken(tokenAddress, true))
  .to.be.reverted;

// Test unauthorized upgrade
await expect(upgrades.upgradeProxy(dexAddress, PforkDexV2, { signer: attacker }))
  .to.be.reverted;
```

#### Order Ownership
```javascript
// Test unauthorized order cancellation
await expect(dex.connect(attacker).cancelOrder(orderId))
  .to.be.revertedWith("Not order owner");
```

#### Private Order Enforcement
```javascript
// Test unauthorized taker filling private order
await expect(dex.connect(unauthorizedUser).fillOrder(privateOrderId, amount))
  .to.be.revertedWith("Not allowed taker");
```

### 2. Reentrancy Attack Tests

#### Withdraw Reentrancy
```solidity
// Malicious Contract Example
contract ReentrancyAttacker {
    PforkDex public dex;
    uint256 public attackCount;
    
    receive() external payable {
        if (attackCount < 5) {
            attackCount++;
            dex.withdrawGas(0.1 ether);
        }
    }
    
    function attack() external {
        dex.depositGas{value: 1 ether}();
        dex.withdrawGas(0.1 ether);
    }
}
```

**Expected Result**: Transaction should revert with reentrancy error.

#### FillOrder Reentrancy
```solidity
// Malicious ERC20 that attempts reentrancy on transfer
contract ReentrancyToken is ERC20 {
    PforkDex public dex;
    uint256 public orderToFill;
    
    function transferFrom(address from, address to, uint256 amount) 
        public override returns (bool) 
    {
        if (msg.sender == address(dex)) {
            // Attempt to fill another order during current fill
            dex.fillOrder(orderToFill, 100);
        }
        return super.transferFrom(from, to, amount);
    }
}
```

**Expected Result**: Transaction should revert due to reentrancy guard.

### 3. Integer Overflow/Underflow Tests

```javascript
// Test maximum values
const MAX_UINT256 = ethers.MaxUint256;

// Attempt to create order with max amounts
await expect(
  dex.makeOrder(
    tokenGet,
    MAX_UINT256,
    tokenGive,
    MAX_UINT256,
    0,
    ethers.ZeroAddress
  )
).to.be.reverted; // Should fail due to insufficient balance

// Test fee calculation with large amounts
const largeAmount = ethers.parseEther("1000000000");
await testFeeCalculation(largeAmount);
```

### 4. Front-Running / MEV Tests

#### Scenario 1: Order Front-Running
```javascript
// User creates profitable order
const tx1 = await dex.makeOrder(
  pforkToken,
  ethers.parseEther("1000"),
  ethers.ZeroAddress,
  ethers.parseEther("3"), // Below market
  0,
  ethers.ZeroAddress
);

// MEV bot attempts to fill before legitimate user
// This is possible on public orders
```

**Mitigation**: 
- Use private orders for sensitive trades
- Use Anti-MEV RPC endpoint
- Set appropriate slippage tolerance

#### Scenario 2: Sandwich Attack
```javascript
// Not applicable to order book DEX
// Orders are matched at fixed prices
```

### 5. Token Safety Tests

#### Non-Standard ERC20 Tokens
```javascript
// Test tokens that don't return bool
// Test tokens with fee-on-transfer
// Test rebasing tokens
// Test tokens with hooks
```

**Current Protection**: SafeERC20 library handles most edge cases.

**Recommendation**: Only verify standard ERC20 tokens.

#### Malicious Token Contract
```solidity
contract MaliciousToken is ERC20 {
    function transferFrom(address, address, uint256) 
        public override returns (bool) 
    {
        // Always return false
        return false;
    }
}
```

**Expected Result**: Deposit should fail gracefully.

### 6. Timestamp Manipulation Tests

```javascript
// Test order expiry with manipulated timestamp
const futureTime = (await time.latest()) + 60;

await dex.makeOrder(
  tokenGet,
  amountGet,
  tokenGive,
  amountGive,
  futureTime,
  ethers.ZeroAddress
);

// Miner could manipulate timestamp by ~15 seconds
// This is acceptable for order expiry use case
await time.increase(45);

// Order should still be fillable
await expect(dex.fillOrder(orderId, amount))
  .to.not.be.reverted;

await time.increase(30);

// Order should be expired
await expect(dex.fillOrder(orderId, amount))
  .to.be.revertedWith("Order expired");
```

### 7. Gas Griefing Tests

```javascript
// Attempt to create many small orders
for (let i = 0; i < 100; i++) {
  await dex.makeOrder(
    tokenGet,
    1, // Minimum amount
    tokenGive,
    1,
    0,
    ethers.ZeroAddress
  );
}

// Check gas costs remain reasonable
```

### 8. Denial of Service Tests

#### Storage Bloat
```javascript
// Attempt to create excessive orders
// Orders remain in storage even after fill/cancel
// Monitor storage growth
```

**Mitigation**: Order cleanup could be implemented in future upgrades.

#### Out of Gas
```javascript
// Test filling large order
const largeOrder = ethers.parseEther("1000000");
await testGasLimit(largeOrder);
```

## Frontend Security Testing

### 1. Wallet Connection Security

#### MetaMask Phishing Protection
```javascript
// Verify wallet address is correct
const expectedAddress = "0x123...";
const connectedAddress = await signer.getAddress();
assert(connectedAddress.toLowerCase() === expectedAddress.toLowerCase());
```

#### Network Verification
```javascript
// Ensure user is on correct network
const chainId = await provider.getNetwork().then(n => n.chainId);
assert(chainId === 47763, "Must be on Neo X network");
```

### 2. Input Validation

#### Amount Input
```javascript
// Test negative amounts
await expect(depositToken("-1")).to.be.rejected;

// Test non-numeric input
await expect(depositToken("abc")).to.be.rejected;

// Test zero amounts
await expect(depositToken("0")).to.be.rejected;

// Test amounts exceeding balance
await expect(depositToken("999999999")).to.be.rejected;
```

#### Address Input
```javascript
// Test invalid address format
await expect(createPrivateOrder("invalid_address")).to.be.rejected;

// Test zero address
await expect(createPrivateOrder(ethers.ZeroAddress)).to.be.rejected;

// Test checksummed addresses
await expect(createPrivateOrder("0xabc...")).to.be.rejected;
```

### 3. Transaction Signing Security

#### Verify Transaction Parameters
```javascript
// Before signing, display:
// - Contract address
// - Function being called
// - All parameters
// - Estimated gas
// - Max fee

const txPreview = {
  to: DEX_CONTRACT_ADDRESS,
  data: encodedFunction,
  value: gasAmount,
  gasLimit: estimatedGas
};

// Show to user for approval
```

#### Simulate Transaction
```javascript
// Use eth_call to simulate before sending
try {
  await dex.callStatic.fillOrder(orderId, amount);
  // Safe to proceed
} catch (error) {
  // Show error to user, don't send transaction
  console.error("Transaction would fail:", error);
}
```

### 4. XSS Protection

#### Sanitize User Input
```javascript
// Don't display raw user input
// Validate and escape all data

// BAD
<div>{userInputAddress}</div>

// GOOD
<div>{isAddress(userInputAddress) ? userInputAddress : "Invalid"}</div>
```

#### Content Security Policy
```html
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'self'; 
               script-src 'self' 'unsafe-inline'; 
               connect-src 'self' https://*.rpc.banelabs.org;">
```

### 5. Local Storage Security

#### Don't Store Sensitive Data
```javascript
// NEVER store in localStorage:
// - Private keys
// - Seed phrases
// - Signed transactions

// OK to store:
// - User preferences
// - RPC endpoint selection
// - UI state
```

### 6. RPC Endpoint Security

#### Verify HTTPS
```javascript
const rpcUrl = selectedRpc;
assert(rpcUrl.startsWith("https://"), "RPC must use HTTPS");
```

#### Rate Limiting
```javascript
// Implement client-side rate limiting
// to avoid hitting RPC limits

const rateLimiter = new RateLimiter({
  maxRequests: 100,
  perSeconds: 60
});
```

## Penetration Testing Scenarios

### Scenario 1: Complete Attack Chain

1. Attacker identifies profitable order in order book
2. Attacker attempts to front-run via higher gas price
3. Attacker's transaction gets mined first
4. Legitimate user's transaction fails or gets worse price

**Defense**: Use private orders for sensitive trades.

### Scenario 2: Sybil Attack on Liquidity

1. Attacker creates many small orders
2. Order book appears to have liquidity
3. Real traders attempt to fill orders
4. Attacker cancels orders or they're too small to be useful

**Defense**: Minimum order sizes could be implemented.

### Scenario 3: Oracle Manipulation

1. Not applicable - no external price oracle
2. Price discovery is purely via order book

### Scenario 4: Governance Attack

1. Not applicable - no governance token yet
2. Owner has full control (should be multisig)

## Security Checklist

### Pre-Deployment

- [ ] All tests pass
- [ ] No compiler warnings
- [ ] Gas optimization reviewed
- [ ] Access control verified
- [ ] Reentrancy guards in place
- [ ] Input validation complete
- [ ] Event emissions correct
- [ ] Emergency pause mechanism (if needed)

### Deployment

- [ ] Deploy from hardware wallet
- [ ] Verify contract on explorer
- [ ] Test basic functions on testnet
- [ ] Transfer ownership to multisig
- [ ] Configure timelock for upgrades
- [ ] Set appropriate fees
- [ ] Verify PFORK token address

### Post-Deployment

- [ ] Monitor for unusual activity
- [ ] Track gas costs
- [ ] Monitor fee collection
- [ ] Review filled orders
- [ ] Check for failed transactions
- [ ] Monitor balance changes

## Incident Response Plan

### 1. Detection

- Monitor contract events in real-time
- Set up alerts for:
  - Large withdrawals
  - Unusual order patterns
  - Failed transactions spike
  - Owner function calls

### 2. Assessment

If suspicious activity detected:
1. Determine severity (critical/high/medium/low)
2. Identify affected users
3. Calculate potential losses
4. Document timeline

### 3. Response

**Critical (Funds at Risk)**
- Consider emergency pause (if implemented)
- Contact affected users
- Prepare upgrade if needed
- Coordinate with block explorers
- Issue public statement

**High (Potential Exploit)**
- Increase monitoring
- Analyze transaction patterns
- Prepare mitigation
- Alert community

**Medium/Low**
- Document for future fix
- Monitor for escalation
- Plan upgrade cycle

### 4. Recovery

- Deploy patched version
- Coordinate upgrade timing
- Test thoroughly on testnet
- Gradual migration if needed
- Post-mortem analysis

## Tools & Resources

### Automated Security Tools

1. **Slither** (Static Analysis)
```bash
pip3 install slither-analyzer
slither smart-contracts/contracts/PforkDex.sol
```

2. **Mythril** (Symbolic Execution)
```bash
pip3 install mythril
myth analyze smart-contracts/contracts/PforkDex.sol
```

3. **Echidna** (Fuzzing)
```bash
# Property-based testing
# Define properties in Solidity
# Run fuzzer to find violations
```

### Manual Review Checklist

- [ ] Review all external calls
- [ ] Check all state modifications
- [ ] Verify all require statements
- [ ] Test all edge cases
- [ ] Review upgrade mechanism
- [ ] Check fee calculations
- [ ] Verify balance accounting
- [ ] Test partial fills
- [ ] Check expiry logic
- [ ] Test private orders

## Recommended Security Practices

1. **Use Multisig for Owner**
   - 3-of-5 or 4-of-7 recommended
   - Hardware wallets for all signers
   - Geographically distributed

2. **Implement Timelock for Upgrades**
   - 48-72 hour delay
   - Allow users to exit if concerned
   - Public announcement of upgrades

3. **Bug Bounty Program**
   - Incentivize responsible disclosure
   - Clear scope and rewards
   - Fast response times

4. **Regular Audits**
   - Annual security review
   - After major upgrades
   - When adding new features

5. **Monitor & Alert**
   - Real-time event monitoring
   - Anomaly detection
   - User reporting mechanism

---

*This security testing guide should be continuously updated as new threats emerge and the protocol evolves.*
