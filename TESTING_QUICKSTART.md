# PforkDex Testing - Quick Start Guide

## 🚀 Getting Started

### Smart Contract Testing

```bash
# Navigate to smart contracts directory
cd smart-contracts

# Install dependencies
npm install

# Run all tests
npm test

# Run with gas reporting
REPORT_GAS=true npm test

# Run with coverage
npm run test:coverage
```

## 📋 What's Been Built

### ✅ Smart Contract Tests (Complete)

Located in `smart-contracts/test/PforkDex.test.js`

**Coverage**: 90+ test cases across 10 categories
- ✅ Initialization & deployment
- ✅ Deposit functionality (PFORK & GAS)
- ✅ Withdraw functionality (PFORK & GAS)
- ✅ Order placement (buy/sell, limit/market)
- ✅ Order execution (full/partial fills)
- ✅ Order cancellation
- ✅ Admin functions
- ✅ UUPS upgradeability
- ✅ Security (reentrancy, access control)
- ✅ PFORK fee discount system

### ✅ Documentation (Complete)

1. **TESTING.md** - Comprehensive testing documentation
   - Full test coverage breakdown
   - Frontend testing guidelines
   - E2E testing scenarios
   - Manual testing checklist
   - Deployment verification

2. **SECURITY_TESTING.md** - Security-focused testing
   - Smart contract security tests
   - Frontend security tests
   - Penetration testing scenarios
   - Incident response plan
   - Security tools & checklists

3. **UAT_GUIDE.md** - User acceptance testing
   - 20 detailed test scenarios
   - Step-by-step instructions
   - Expected results for each test
   - Bug reporting templates
   - Sign-off checklist

4. **smart-contracts/README_TESTING.md** - Quick reference
   - Test execution commands
   - Writing new tests
   - CI/CD integration
   - Troubleshooting guide

## 🧪 Test Execution Examples

### Run Everything

```bash
cd smart-contracts
npm install
npm test
```

Expected output:
```
  PforkDex - Comprehensive Test Suite
    Initialization
      ✓ Should initialize with correct parameters
      ✓ Should reject zero address for fee account
      ✓ Should reject zero address for PFORK token
      ✓ Should reject fee > 100%
    Deposit Functionality
      ✓ Should deposit PFORK tokens correctly
      ✓ Should deposit native GAS correctly
      ... (90+ more tests)

  90 passing (15s)
```

### Run Specific Category

```bash
# Test only deposits
npx hardhat test --grep "Deposit Functionality"

# Test only security
npx hardhat test --grep "Security"

# Test only order placement
npx hardhat test --grep "Order Placement"
```

### Check Gas Costs

```bash
REPORT_GAS=true npm test
```

Shows gas usage for each function:
```
·-------------------------------------|----------------------------|-------------|----------------------------·
|        Solc version: 0.8.20         ·  Optimizer enabled: true  ·  Runs: 200  ·  Block limit: 30000000 gas  │
······································|····························|·············|·····························
|  Methods                                                                                                    │
···················|··················|·············|··············|·············|···············|··············
|  Contract        ·  Method          ·  Min        ·  Max         ·  Avg        ·  # calls      ·  usd (avg)  │
···················|··················|·············|··············|·············|···············|··············
|  PforkDex        ·  depositToken    ·      65234  ·      82234   ·     68423   ·          45   ·       -      │
|  PforkDex        ·  depositGas      ·      43156  ·      48156   ·     45234   ·          32   ·       -      │
|  PforkDex        ·  makeOrder       ·     118432  ·     125432   ·    121234   ·          78   ·       -      │
|  PforkDex        ·  fillOrder       ·     176543  ·     189543   ·    182343   ·          56   ·       -      │
···················|··················|·············|··············|·············|···············|··············
```

## 🔍 Test Categories Breakdown

### Critical Path Tests (Must Pass)

1. **Deposits & Withdrawals**
   - User can deposit PFORK and GAS
   - User can withdraw PFORK and GAS
   - Balances update correctly

2. **Order Creation**
   - Buy orders created successfully
   - Sell orders created successfully
   - Funds locked appropriately

3. **Order Execution**
   - Orders fill correctly
   - Fees calculated accurately
   - Balances transferred properly

4. **Security**
   - Reentrancy protected
   - Access control enforced
   - Input validation working

### Advanced Feature Tests

5. **Partial Fills**
   - Orders can be partially filled
   - Remaining amounts tracked
   - Multiple fills complete order

6. **Private Orders (RFQ)**
   - Only allowed taker can fill
   - Other users rejected
   - Access control enforced

7. **Order Expiry**
   - Expired orders rejected
   - Active orders fillable
   - Timestamp validation works

8. **PFORK Discounts**
   - Discount applied with sufficient PFORK
   - Standard fee without discount
   - Correct fee calculations

## 🎯 Testing Workflow

### For Developers

```bash
# 1. Make code changes
vim smart-contracts/contracts/PforkDex.sol

# 2. Run tests
npm test

# 3. Check coverage
npm run test:coverage

# 4. Review gas costs
REPORT_GAS=true npm test

# 5. Fix any failures, repeat
```

### For QA

1. **Review**: Read `TESTING.md` for full test plan
2. **Execute**: Run smart contract tests
3. **Manual**: Follow `UAT_GUIDE.md` for manual testing
4. **Security**: Check `SECURITY_TESTING.md` for security tests
5. **Report**: Document any issues found

### For Product Managers

1. **Review**: `UAT_GUIDE.md` - All 20 user scenarios
2. **Verify**: Each scenario matches requirements
3. **Sign-off**: Use final approval checklist
4. **Deploy**: Proceed with deployment if all pass

## 📊 Test Coverage

### Current Status

| Component | Coverage | Status |
|-----------|----------|--------|
| Smart Contracts | 90+ tests | ✅ Complete |
| Security Tests | Comprehensive | ✅ Complete |
| Documentation | Full suite | ✅ Complete |
| Frontend Tests | Guidelines | ⚠️ To be implemented |
| E2E Tests | Scenarios defined | ⚠️ To be implemented |

### What's Tested

✅ **All contract functions**
- depositToken, depositGas
- withdrawToken, withdrawGas
- makeOrder, fillOrder, cancelOrder
- Admin functions (setFeeAccount, setFeeBps, etc.)
- Upgrade mechanism

✅ **All security concerns**
- Reentrancy attacks
- Access control
- Integer overflow
- Input validation
- Expiry enforcement

✅ **All edge cases**
- Zero amounts
- Maximum values
- Insufficient balances
- Invalid addresses
- Already-filled orders
- Expired orders

### What Needs Implementation

⚠️ **Frontend Integration Tests**
- Web3Context testing
- Contract hooks testing
- UI component testing

⚠️ **E2E Tests**
- Full user journey automation
- Cross-browser testing
- Mobile testing

*Note: Frontend tests are documented but not yet implemented. See `TESTING.md` for guidelines.*

## 🛡️ Security Testing

### Run Security Checks

```bash
# Install analysis tools
pip3 install slither-analyzer mythril

# Run Slither (static analysis)
cd smart-contracts
slither contracts/PforkDex.sol

# Run Mythril (symbolic execution)
myth analyze contracts/PforkDex.sol
```

### Key Security Tests

All in `test/PforkDex.test.js`:

```bash
# Test reentrancy protection
npx hardhat test --grep "Security - Reentrancy"

# Test access control
npx hardhat test --grep "Admin Functions"

# Test input validation
npx hardhat test --grep "reject"
```

## 📱 Manual Testing

For manual/UAT testing, follow `UAT_GUIDE.md`:

### Quick Manual Test Sequence

1. **Connect** wallet to DEX
2. **Deposit** 100 PFORK tokens
3. **Create** sell order (100 PFORK for 0.4 GAS)
4. **View** order in order book
5. **Fill** your own order with second account
6. **Verify** balances updated correctly
7. **Withdraw** GAS received

Expected time: ~5 minutes per sequence

## 🚨 Known Issues

See `TESTING.md` section "Known Issues & Limitations"

Current limitations:
- Order book size (50 orders displayed)
- No price oracle (price discovery via order book)
- MEV exposure on public orders
- Gas costs higher than CEX

## ✅ Pre-Deployment Checklist

Before deploying to mainnet:

### Smart Contract
- [ ] All 90+ tests passing
- [ ] Gas costs reviewed and acceptable
- [ ] No compiler warnings
- [ ] Contract verified on testnet
- [ ] Security audit completed (recommended)

### Frontend
- [ ] Manual UAT completed
- [ ] All 20 scenarios tested
- [ ] Mobile testing done
- [ ] Cross-browser testing done

### Security
- [ ] Reentrancy tests pass
- [ ] Access control tests pass
- [ ] Input validation tests pass
- [ ] Security checklist complete

### Documentation
- [ ] All docs reviewed
- [ ] User guide available
- [ ] Support channels ready

## 📚 Additional Resources

### Documentation Files

1. `TESTING.md` - Main testing documentation (comprehensive)
2. `SECURITY_TESTING.md` - Security-focused testing guide
3. `UAT_GUIDE.md` - User acceptance testing manual
4. `smart-contracts/README_TESTING.md` - Contract testing reference
5. `smart-contracts/README.md` - Deployment & upgrade guide

### External Resources

- [Hardhat Testing](https://hardhat.org/tutorial/testing-contracts)
- [OpenZeppelin Security](https://docs.openzeppelin.com/contracts/4.x/api/security)
- [Ethereum Testing Best Practices](https://ethereum.org/en/developers/docs/smart-contracts/testing/)

## 🤝 Contributing Tests

To add new tests:

1. Follow the template in `smart-contracts/README_TESTING.md`
2. Use descriptive test names
3. Test both success and failure cases
4. Include edge cases
5. Verify events and state changes
6. Run full suite before committing

## 💬 Support

Questions about testing?

1. Check documentation first (TESTING.md, SECURITY_TESTING.md, UAT_GUIDE.md)
2. Review existing test examples
3. Consult Hardhat documentation
4. Ask in project channels

---

**Summary**: Smart contract testing is comprehensive and complete (90+ tests). Frontend testing is documented but needs implementation. Security testing guide is comprehensive. UAT guide provides detailed manual testing procedures.

**Next Steps**: 
1. Run smart contract tests: `cd smart-contracts && npm test`
2. Review gas costs: `REPORT_GAS=true npm test`
3. Implement frontend tests (optional, guidelines in TESTING.md)
4. Complete manual UAT following UAT_GUIDE.md before production deployment

---

*Created: November 21, 2025*
*Last Updated: November 21, 2025*
