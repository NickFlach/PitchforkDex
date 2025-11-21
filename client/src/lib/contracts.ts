import { DEX_CONTRACT_ADDRESS, PFORK_TOKEN_ADDRESS } from '@/config';
import DEX_ABI_JSON from './dex-abi.json';

// Full ABI for PforkDex contract
export const DEX_ABI = DEX_ABI_JSON as any;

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
