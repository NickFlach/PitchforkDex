import { DEX_CONTRACT_ADDRESS, PFORK_TOKEN_ADDRESS } from '@/config';

// ABI for PforkDex contract
export const DEX_ABI = [
  // View Functions
  'function orders(uint256) view returns (uint256 id, address trader, address tokenGet, uint256 amountGet, address tokenGive, uint256 amountGive, uint256 timestamp, bool isFilled, uint256 amountFilled, uint256 expiry, address allowedTaker)',
  'function orderCount() view returns (uint256)',
  'function tokens(address token, address user) view returns (uint256)',
  'function verifiedTokens(address) view returns (bool)',
  'function feeBps() view returns (uint256)',
  'function pforkDiscountBalance() view returns (uint256)',
  'function pforkDiscountFeeBps() view returns (uint256)',
  'function remainingAmountGet(uint256 orderId) view returns (uint256)',
  'function quoteOrder(uint256 orderId, uint256 amountGetDesired, address taker) view returns (uint256 amountGet, uint256 amountGive, uint256 feeAmount, uint256 effectiveFeeBps)',
  
  // Write Functions
  'function depositToken(address token, uint256 amount)',
  'function depositGas() payable',
  'function withdrawToken(address token, uint256 amount)',
  'function makeOrder(address tokenGet, uint256 amountGet, address tokenGive, uint256 amountGive, uint256 expiry, address allowedTaker)',
  'function cancelOrder(uint256 orderId)',
  'function fillOrder(uint256 orderId, uint256 amountGetDesired)',
  
  // Events
  'event Deposit(address indexed token, address indexed user, uint256 amount, uint256 balance)',
  'event Withdraw(address indexed token, address indexed user, uint256 amount, uint256 balance)',
  'event OrderMade(uint256 indexed id, address indexed trader, address tokenGet, uint256 amountGet, address tokenGive, uint256 amountGive, uint256 expiry, address allowedTaker, uint256 timestamp)',
  'event OrderCancelled(uint256 indexed id, address indexed trader, address tokenGet, uint256 amountGet, address tokenGive, uint256 amountGive, uint256 timestamp)',
  'event Trade(uint256 indexed id, address indexed taker, address indexed maker, address tokenGet, uint256 amountGet, address tokenGive, uint256 amountGive, uint256 feeAmount, uint256 effectiveFeeBps, uint256 timestamp)',
] as const;

// Standard ERC20 ABI
export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
] as const;

export const NATIVE_GAS = '0x0000000000000000000000000000000000000000';

export { DEX_CONTRACT_ADDRESS, PFORK_TOKEN_ADDRESS };
