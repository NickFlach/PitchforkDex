# User Acceptance Testing (UAT) Guide
## PforkDex - Decentralized Exchange

## Overview

This guide provides step-by-step instructions for user acceptance testing of the PforkDex trading platform. Complete all scenarios to ensure the platform is ready for production use.

## Prerequisites

### Before You Begin

1. **Browser**: Chrome, Firefox, or Brave (with MetaMask extension)
2. **Wallet**: MetaMask or compatible Web3 wallet
3. **Network**: Connected to Neo X Testnet (for testing) or Mainnet (for production)
4. **Test Tokens**: 
   - Testnet GAS (get from faucet)
   - Testnet PFORK tokens (request from team)

### Test Environment URLs

- **Testnet**: [Your testnet URL]
- **Mainnet**: [Your production URL]
- **Contract Address**: `0x62Cf7e56D5AA77002995F4f8037bCa649988cE62`
- **PFORK Token**: `0x216490C8E6b33b4d8A2390dADcf9f433E30da60F`

## Test Scenarios

### Scenario 1: Wallet Connection

**Objective**: Verify wallet connection works correctly

#### Steps:
1. Navigate to the DEX homepage
2. Click "Connect Wallet" button
3. Select MetaMask from wallet options
4. Approve connection in MetaMask popup

#### Expected Results:
- [ ] Wallet address displays in header (shortened format)
- [ ] Correct network shown (Neo X - Chain ID: 47763)
- [ ] If wrong network, auto-prompt to switch
- [ ] Connection status shows "Connected"

#### Edge Cases to Test:
- [ ] Connect with wrong network → Should prompt to switch
- [ ] Reject connection → Should show error message
- [ ] No wallet extension → Should show install prompt
- [ ] Switch accounts in MetaMask → UI updates address
- [ ] Disconnect wallet → UI returns to disconnected state

---

### Scenario 2: Deposit Tokens

**Objective**: Successfully deposit PFORK tokens into DEX

#### Steps:
1. Ensure wallet is connected
2. Navigate to "Deposit" tab
3. Enter amount of PFORK to deposit (e.g., 100)
4. Click "Approve PFORK" button
5. Confirm approval transaction in MetaMask
6. Wait for approval confirmation
7. Click "Deposit PFORK" button
8. Confirm deposit transaction in MetaMask
9. Wait for deposit confirmation

#### Expected Results:
- [ ] Approval transaction appears in MetaMask
- [ ] Approval transaction confirms successfully
- [ ] "Deposit PFORK" button becomes enabled
- [ ] Deposit transaction appears in MetaMask
- [ ] Deposit transaction confirms successfully
- [ ] DEX balance updates to show deposited amount
- [ ] Wallet balance decreases by deposit amount
- [ ] Success notification appears

#### Test Cases:
- [ ] Deposit minimum amount (0.0001 PFORK)
- [ ] Deposit maximum wallet balance
- [ ] Deposit partial wallet balance (50%)
- [ ] Attempt deposit without approval → Should fail gracefully
- [ ] Attempt deposit > wallet balance → Should show error
- [ ] Attempt deposit of 0 → Should show error

---

### Scenario 3: Deposit Native GAS

**Objective**: Successfully deposit native GAS into DEX

#### Steps:
1. Navigate to "Deposit" tab
2. Enter amount of GAS to deposit (e.g., 0.1)
3. Click "Deposit GAS" button
4. Confirm transaction in MetaMask
5. Wait for confirmation

#### Expected Results:
- [ ] Transaction appears in MetaMask with correct amount
- [ ] Transaction confirms successfully
- [ ] DEX GAS balance updates
- [ ] Wallet GAS balance decreases (+ gas fee)
- [ ] Success notification appears

#### Test Cases:
- [ ] Deposit minimum GAS (0.001)
- [ ] Deposit large amount (1.0 GAS)
- [ ] Attempt deposit > wallet balance → Should show error
- [ ] Attempt deposit of 0 → Should show error

---

### Scenario 4: Place Buy Order (Limit)

**Objective**: Create a limit buy order for PFORK with GAS

#### Steps:
1. Ensure you have GAS deposited in DEX
2. Navigate to "Buy" tab
3. Select "Limit" order type
4. Enter PFORK amount you want to buy (e.g., 250)
5. Enter GAS amount you're willing to pay (e.g., 1.0)
6. Review price (GAS/PFORK = 0.004 in this example)
7. Click "Place Buy Order"
8. Confirm transaction in MetaMask
9. Wait for confirmation

#### Expected Results:
- [ ] Order appears in order book under "Buy Orders"
- [ ] Order shows correct amounts and price
- [ ] DEX GAS balance decreases (locked for order)
- [ ] Order status shows as "Open"
- [ ] Order has unique ID
- [ ] Success notification appears

#### Test Cases:
- [ ] Place order at market price
- [ ] Place order above market price (should fill immediately)
- [ ] Place order below market price (stays in book)
- [ ] Attempt order without sufficient balance → Should fail
- [ ] Attempt order with 0 amount → Should fail
- [ ] Place multiple orders at different prices

---

### Scenario 5: Place Sell Order (Limit)

**Objective**: Create a limit sell order for PFORK

#### Steps:
1. Ensure you have PFORK deposited in DEX
2. Navigate to "Sell" tab
3. Select "Limit" order type
4. Enter PFORK amount to sell (e.g., 100)
5. Enter GAS amount you want to receive (e.g., 0.4)
6. Review price
7. Click "Place Sell Order"
8. Confirm transaction
9. Wait for confirmation

#### Expected Results:
- [ ] Order appears in order book under "Sell Orders"
- [ ] Order shows correct amounts and price
- [ ] DEX PFORK balance decreases (locked)
- [ ] Order status shows as "Open"
- [ ] Success notification appears

---

### Scenario 6: Fill an Order

**Objective**: Execute a trade by filling an existing order

#### Steps:
1. View order book with available orders
2. Click on a buy order (if you want to sell) or sell order (if you want to buy)
3. Review order details in modal
4. Ensure you have sufficient balance of required token
5. Click "Fill Order" button
6. Confirm transaction
7. Wait for confirmation

#### Expected Results:
- [ ] Trade executes successfully
- [ ] Your balance updates correctly:
  - Gave: Token decreased by trade amount + fee
  - Received: Token increased by trade amount
- [ ] Fee deducted and sent to fee account
- [ ] Order removed from book (if fully filled) or partially filled
- [ ] Trade appears in "Recent Trades" history
- [ ] Price chart updates with new trade
- [ ] Success notification appears

#### Test Cases:
- [ ] Fill order completely
- [ ] Fill order partially (50%)
- [ ] Fill rest of partially filled order
- [ ] Attempt to fill your own order → Should fail
- [ ] Attempt to fill with insufficient balance → Should fail
- [ ] Fill multiple orders in sequence

---

### Scenario 7: Place Market Order

**Objective**: Execute an immediate trade at best available price

#### Steps:
1. Navigate to Buy or Sell tab
2. Select "Market" order type
3. Enter amount you want to trade
4. Review estimated execution price
5. Click "Place Market Order"
6. Confirm transaction
7. Wait for confirmation

#### Expected Results:
- [ ] Order matches with best available price
- [ ] Trade executes immediately
- [ ] No order remains in order book
- [ ] Balances update correctly
- [ ] Trade appears in history
- [ ] Success notification appears

#### Test Cases:
- [ ] Market buy with sufficient liquidity
- [ ] Market sell with sufficient liquidity
- [ ] Partial market order (if liquidity insufficient)
- [ ] Market order when book is empty → Should show warning

---

### Scenario 8: Private Order (RFQ Style)

**Objective**: Create an order only fillable by specific address

#### Steps:
1. Navigate to Buy or Sell tab
2. Enable "Private Order" toggle
3. Enter allowed taker address
4. Enter order amounts
5. Click "Place Order"
6. Confirm transaction
7. Share order ID with intended taker

**From Intended Taker's Perspective:**
8. View private order in order book
9. Fill order successfully

**From Unauthorized User's Perspective:**
10. Attempt to fill same order
11. Should be rejected

#### Expected Results:
- [ ] Private order created with correct taker address
- [ ] Order shows "Private" indicator in UI
- [ ] Intended taker can fill order
- [ ] Other users cannot fill order
- [ ] Clear error message for unauthorized users

---

### Scenario 9: Order with Expiry

**Objective**: Create an order that expires after specific time

#### Steps:
1. Navigate to Buy or Sell tab
2. Enable "Set Expiry" option
3. Select expiry time (e.g., 1 hour from now)
4. Enter order details
5. Click "Place Order"
6. Confirm transaction

**After Expiry Time:**
7. Attempt to fill expired order
8. Should be rejected

#### Expected Results:
- [ ] Order created with correct expiry timestamp
- [ ] Order shows "Expires at: [time]" in UI
- [ ] Order fillable before expiry
- [ ] Order not fillable after expiry
- [ ] Clear expiry indication in order book

---

### Scenario 10: Cancel Order

**Objective**: Cancel an unfilled order

#### Steps:
1. View your open orders
2. Click "Cancel" on an order
3. Confirm cancellation
4. Confirm transaction in MetaMask
5. Wait for confirmation

#### Expected Results:
- [ ] Order removed from order book
- [ ] Locked funds returned to available balance
- [ ] Transaction confirms successfully
- [ ] Order status updates to "Cancelled"
- [ ] Success notification appears

#### Test Cases:
- [ ] Cancel unfilled order
- [ ] Cancel partially filled order
- [ ] Attempt to cancel someone else's order → Should fail
- [ ] Attempt to cancel already filled order → Should fail

---

### Scenario 11: Withdraw Tokens

**Objective**: Withdraw PFORK tokens from DEX to wallet

#### Steps:
1. Navigate to "Withdraw" tab
2. Enter PFORK amount to withdraw
3. Click "Withdraw PFORK"
4. Confirm transaction
5. Wait for confirmation

#### Expected Results:
- [ ] Transaction confirms successfully
- [ ] DEX PFORK balance decreases
- [ ] Wallet PFORK balance increases
- [ ] Withdrawal appears in transaction history
- [ ] Success notification appears

#### Test Cases:
- [ ] Withdraw partial balance
- [ ] Withdraw full balance
- [ ] Attempt to withdraw more than available → Should fail
- [ ] Attempt to withdraw locked funds → Should fail
- [ ] Withdraw after cancelling order

---

### Scenario 12: Withdraw Native GAS

**Objective**: Withdraw native GAS from DEX to wallet

#### Steps:
1. Navigate to "Withdraw" tab
2. Enter GAS amount to withdraw
3. Click "Withdraw GAS"
4. Confirm transaction
5. Wait for confirmation

#### Expected Results:
- [ ] Transaction confirms successfully
- [ ] DEX GAS balance decreases
- [ ] Wallet GAS balance increases (minus gas fee)
- [ ] Success notification appears

---

### Scenario 13: RPC Endpoint Switching

**Objective**: Switch between different RPC endpoints

#### Steps:
1. Click RPC indicator in header
2. View current RPC endpoint
3. Select different endpoint from list
4. Confirm switch

#### Expected Results:
- [ ] RPC endpoint updates successfully
- [ ] Connection remains stable
- [ ] Data loads from new RPC
- [ ] No loss of wallet connection
- [ ] Selected RPC persists on page reload

#### Test Cases:
- [ ] Switch to each available RPC
- [ ] Test Anti-MEV RPC (mainnet-5)
- [ ] Switch during active session
- [ ] Switch back to original

---

### Scenario 14: Order Book Display

**Objective**: Verify order book displays correctly

#### Expected Results:
- [ ] Buy orders sorted by price (descending)
- [ ] Sell orders sorted by price (ascending)
- [ ] Spreads calculated correctly
- [ ] Order amounts displayed accurately
- [ ] Total values calculated correctly
- [ ] Private orders indicated clearly
- [ ] Expired orders filtered out
- [ ] Your own orders highlighted
- [ ] Order book updates in real-time

---

### Scenario 15: Trade History

**Objective**: View recent trading activity

#### Expected Results:
- [ ] Recent trades displayed chronologically
- [ ] Trade prices accurate
- [ ] Trade amounts accurate
- [ ] Buyer/seller addresses shown
- [ ] Transaction hashes linkable to explorer
- [ ] Your trades highlighted
- [ ] Fee amounts displayed
- [ ] Updates after each trade

---

### Scenario 16: Price Chart

**Objective**: View price history chart

#### Expected Results:
- [ ] Chart displays price over time
- [ ] Recent trades update chart
- [ ] Chart time periods selectable (1H, 1D, 1W, 1M)
- [ ] Hover shows exact price/time
- [ ] Chart responsive to window size
- [ ] Accurate price calculations

---

### Scenario 17: Mobile Responsiveness

**Objective**: Test platform on mobile devices

#### Steps:
1. Access platform on mobile device
2. Test all core functions
3. Verify UI/UX quality

#### Expected Results:
- [ ] Layout adjusts to screen size
- [ ] All buttons accessible
- [ ] Forms usable on mobile
- [ ] Wallet connection works
- [ ] Charts display correctly
- [ ] Order book readable
- [ ] No horizontal scrolling
- [ ] Touch interactions work

---

### Scenario 18: Error Handling

**Objective**: Verify proper error messages

#### Test Cases:
- [ ] Insufficient balance → Clear error message
- [ ] Transaction rejection → User-friendly explanation
- [ ] Network error → Retry option provided
- [ ] Invalid input → Field validation message
- [ ] Expired order fill attempt → Expiry explanation
- [ ] Private order unauthorized fill → Permission error
- [ ] RPC failure → Fallback or retry prompt

---

### Scenario 19: Loading States

**Objective**: Verify loading indicators display

#### Expected Results:
- [ ] Wallet connecting → Loading spinner
- [ ] Transaction pending → Progress indicator
- [ ] Fetching orders → Skeleton loaders
- [ ] Deposits/withdrawals → Status updates
- [ ] Order placement → Button disabled with spinner
- [ ] No frozen UI during operations

---

### Scenario 20: PFORK Fee Discount

**Objective**: Verify fee discount for PFORK holders

#### Prerequisites:
- Admin has configured discount (e.g., 1000 PFORK = 0.15% fee)

#### Steps:
1. Deposit 1000+ PFORK tokens
2. Execute a trade
3. Verify fee charged

#### Expected Results:
- [ ] Reduced fee applied (0.15% instead of 0.3%)
- [ ] Fee discount shown in UI
- [ ] Correct fee calculation
- [ ] Fee account receives discounted amount

#### Test Cases:
- [ ] Trade with sufficient PFORK balance
- [ ] Trade with insufficient PFORK balance (standard fee)
- [ ] Withdraw PFORK mid-session (fee updates)

---

## Performance Testing

### Load Times
- [ ] Initial page load < 3 seconds
- [ ] Wallet connection < 2 seconds
- [ ] Order book load < 1 second
- [ ] Transaction submission < 500ms

### Transaction Times
- [ ] Deposit confirmation < 30 seconds
- [ ] Order placement confirmation < 20 seconds
- [ ] Order fill confirmation < 30 seconds
- [ ] Withdrawal confirmation < 30 seconds

*Note: Times vary by network congestion*

---

## Accessibility Testing

### Keyboard Navigation
- [ ] Tab through all interactive elements
- [ ] Enter/Space activate buttons
- [ ] Esc closes modals
- [ ] All features accessible without mouse

### Screen Reader
- [ ] Balance amounts announced
- [ ] Button purposes clear
- [ ] Form labels present
- [ ] Error messages read aloud

### Visual
- [ ] Sufficient color contrast
- [ ] Text readable at 200% zoom
- [ ] No information conveyed by color alone
- [ ] Focus indicators visible

---

## Cross-Browser Testing

Test on:
- [ ] Chrome (latest)
- [ ] Firefox (latest)
- [ ] Brave (latest)
- [ ] Safari (latest) - Mac/iOS
- [ ] Edge (latest)

---

## UAT Sign-Off Checklist

### Critical Functions
- [ ] Wallet connection works
- [ ] Deposits succeed
- [ ] Withdrawals succeed
- [ ] Orders placed successfully
- [ ] Orders filled successfully
- [ ] Orders cancelled successfully
- [ ] Fees calculated correctly
- [ ] Balances accurate

### User Experience
- [ ] Interface intuitive
- [ ] Navigation clear
- [ ] Error messages helpful
- [ ] Loading states appropriate
- [ ] Mobile experience good
- [ ] Performance acceptable

### Security
- [ ] Transactions require approval
- [ ] Sensitive data not exposed
- [ ] HTTPS enforced
- [ ] Contract addresses correct
- [ ] Network validation works

### Edge Cases
- [ ] All error scenarios handled
- [ ] Boundary values tested
- [ ] Network failures managed
- [ ] Race conditions handled

---

## Bug Reporting Template

```markdown
**Summary**: [Brief description]

**Severity**: Critical / High / Medium / Low

**Steps to Reproduce**:
1. [First step]
2. [Second step]
3. [Etc.]

**Expected Behavior**: [What should happen]

**Actual Behavior**: [What actually happened]

**Environment**:
- Browser: [Chrome 120.0]
- Network: [Testnet/Mainnet]
- Wallet: [MetaMask 11.0]
- Contract: [0x123...]

**Screenshots**: [If applicable]

**Transaction Hash**: [If applicable]

**Additional Context**: [Any other relevant info]
```

---

## Final Approval

UAT Completed By: ___________________

Date: ___________________

Approved for Production: ☐ Yes ☐ No

Signature: ___________________

Notes: ___________________

---

*This UAT guide should be completed before each major release.*
