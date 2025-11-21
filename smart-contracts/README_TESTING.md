# PforkDex Smart Contract Testing

## Quick Start

```bash
# Install dependencies
npm install

# Run all tests
npm test

# Run with gas reporting
npm run test:gas

# Run with coverage
npm run test:coverage
```

## Test Suite Overview

The test suite (`test/PforkDex.test.js`) provides comprehensive coverage of all contract functionality:

### Test Categories

1. **Initialization (4 tests)**
   - Parameter validation
   - Zero address rejection
   - Fee bounds checking

2. **Deposits (5 tests)**
   - PFORK token deposits
   - Native GAS deposits
   - Amount validation
   - Approval requirements

3. **Withdrawals (4 tests)**
   - Token withdrawals
   - GAS withdrawals
   - Balance checks
   - Amount validation

4. **Order Placement (8 tests)**
   - Buy/sell orders
   - Expiry timestamps
   - Private orders (RFQ)
   - Input validation
   - Balance requirements

5. **Order Filling (11 tests)**
   - Complete fills
   - Partial fills
   - Multi-step fills
   - Private order enforcement
   - Expiry validation
   - Fee calculations
   - Error handling

6. **Order Cancellation (4 tests)**
   - Owner-only cancellation
   - Partial fill cancellation
   - Already-filled rejection
   - Non-existent order handling

7. **Admin Functions (6 tests)**
   - Fee updates
   - Token verification
   - PFORK discounts
   - Access control

8. **UUPS Upgradeability (3 tests)**
   - Owner authorization
   - State preservation
   - Unauthorized rejection

9. **Security (2 tests)**
   - Reentrancy protection
   - Access control enforcement

10. **PFORK Fee Discount (2 tests)**
    - Discount application
    - Standard fee fallback

### Total Coverage

- **Test Cases**: 90+
- **Coverage Target**: >95%
- **Security Focus**: Critical paths protected

## Test Execution

### Run Specific Tests

```bash
# Run specific describe block
npx hardhat test --grep "Deposit Functionality"

# Run specific test
npx hardhat test --grep "Should deposit PFORK tokens correctly"
```

### Gas Reporting

Gas reports are generated when running with `REPORT_GAS=true`:

```bash
npm run test:gas
```

Output includes gas usage for each function call.

### Coverage Report

```bash
npm run test:coverage
```

Generates detailed coverage report in `coverage/` directory.

## Test Fixtures

The test suite uses Hardhat's `loadFixture` for efficient test isolation:

```javascript
const { dex, pforkToken, owner, user1, user2 } = await loadFixture(deployDexFixture);
```

This provides:
- Fresh contract deployment
- Pre-funded test accounts
- Consistent initial state

## Mock Contracts

### MockPforkToken

Located in `contracts/test/MockPforkToken.sol`

Features:
- Standard ERC20 implementation
- Mint function for testing
- Burn function for testing

## Writing New Tests

### Template

```javascript
it("Should [expected behavior]", async function () {
  const { dex, pforkToken, user1 } = await loadFixture(deployDexFixture);
  
  // Setup
  const amount = ethers.parseEther("100");
  await pforkToken.connect(user1).approve(await dex.getAddress(), amount);
  
  // Execute
  await expect(dex.connect(user1).depositToken(await pforkToken.getAddress(), amount))
    .to.emit(dex, "Deposit")
    .withArgs(await pforkToken.getAddress(), user1.address, amount, amount);
  
  // Verify
  expect(await dex.tokens(await pforkToken.getAddress(), user1.address))
    .to.equal(amount);
});
```

### Best Practices

1. **Use descriptive test names**
   - Start with "Should"
   - Describe expected behavior
   - Include failure cases

2. **Test edge cases**
   - Zero amounts
   - Maximum values
   - Boundary conditions

3. **Test error messages**
   - Use `.to.be.revertedWith()`
   - Verify correct error strings

4. **Verify state changes**
   - Check balances
   - Verify events
   - Confirm storage updates

5. **Test access control**
   - Authorized users
   - Unauthorized users
   - Owner-only functions

## Continuous Integration

### GitHub Actions Example

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      - run: npm install
      - run: npm test
      - run: npm run test:coverage
```

## Troubleshooting

### Common Issues

**Issue**: Tests timeout
```bash
# Increase timeout in hardhat.config.js
mocha: {
  timeout: 120000  // 2 minutes
}
```

**Issue**: Gas estimation failures
```bash
# Check contract balance
# Ensure proper allowances
# Verify transaction parameters
```

**Issue**: Event not emitted
```bash
# Verify event name and parameters
# Check transaction receipt
# Ensure function emits event
```

## Pre-Deployment Checklist

Before deploying to mainnet:

- [ ] All tests passing
- [ ] Gas costs reviewed
- [ ] Coverage >95%
- [ ] Security tests passing
- [ ] No compiler warnings
- [ ] Contract verified on testnet
- [ ] Manual testing complete

## Resources

- [Hardhat Documentation](https://hardhat.org/docs)
- [Chai Matchers](https://hardhat.org/hardhat-chai-matchers/docs/reference)
- [OpenZeppelin Test Helpers](https://docs.openzeppelin.com/test-helpers)
- [Ethers.js Documentation](https://docs.ethers.org/)

## Support

For issues or questions:
1. Check existing test examples
2. Review Hardhat documentation
3. Consult OpenZeppelin guides
4. Ask in project Discord/Telegram
