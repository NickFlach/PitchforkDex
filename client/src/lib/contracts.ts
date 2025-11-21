import { DEX_CONTRACT_ADDRESS, PFORK_TOKEN_ADDRESS } from '@/config';

// Minimal ABI for PforkDex contract - using ethers.js format
export const DEX_ABI = [
  'function tokens(address, address) view returns (uint256)',
  'function orderCount() view returns (uint256)',
  'function orders(uint256) view returns (uint256, address, address, uint256, address, uint256, uint256, bool, uint256, uint256, address)',
  'function depositToken(address, uint256)',
  'function depositGas() payable',
  'function withdrawToken(address, uint256)',
  'function makeOrder(address, uint256, address, uint256, uint256, address) returns (uint256)',
  'function cancelOrder(uint256)',
  'function fillOrder(uint256, uint256)',
  'function verifyToken(address, bool)',
  'function pforkToken() view returns (address)',
  'event Trade(uint256 indexed, address indexed, address indexed, address, uint256, address, uint256, uint256, uint256, uint256)',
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
