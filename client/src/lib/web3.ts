import { BrowserProvider, JsonRpcProvider, Contract, parseEther, formatEther, parseUnits, formatUnits } from 'ethers';
import { NEO_X_RPC, NEO_X_CHAIN_ID, RPC_ENDPOINTS } from '@/config';

export let provider = new JsonRpcProvider(NEO_X_RPC, NEO_X_CHAIN_ID);

export function setProvider(rpcUrl: string) {
  provider = new JsonRpcProvider(rpcUrl, NEO_X_CHAIN_ID);
}

export async function connectWallet(selectedRpc: string = NEO_X_RPC): Promise<BrowserProvider | null> {
  if (typeof window.ethereum === 'undefined') {
    throw new Error('MetaMask or compatible wallet not found');
  }

  try {
    // Request account access
    await window.ethereum.request({ method: 'eth_requestAccounts' });
    
    const browserProvider = new BrowserProvider(window.ethereum);
    
    // Check and switch to NEO X network
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${NEO_X_CHAIN_ID.toString(16)}` }],
      });
    } catch (switchError: any) {
      // This error code indicates that the chain has not been added to MetaMask
      if (switchError.code === 4902) {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: `0x${NEO_X_CHAIN_ID.toString(16)}`,
            chainName: 'NEO X Mainnet',
            nativeCurrency: {
              name: 'GAS',
              symbol: 'GAS',
              decimals: 18
            },
            rpcUrls: RPC_ENDPOINTS.map(ep => ep.url),
            blockExplorerUrls: ['https://xexplorer.neo.org', 'https://neoxscan.ngd.network']
          }],
        });
      } else {
        throw switchError;
      }
    }
    
    // Update global provider with selected RPC
    setProvider(selectedRpc);
    
    return browserProvider;
  } catch (error) {
    console.error('Failed to connect wallet:', error);
    return null;
  }
}

export async function getConnectedAddress(): Promise<string | null> {
  if (typeof window.ethereum === 'undefined') return null;
  
  try {
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    return await signer.getAddress();
  } catch {
    return null;
  }
}

export interface TokenMetadata {
  name: string;
  symbol: string;
  decimals: number;
}

export async function fetchTokenMetadata(tokenAddress: string): Promise<TokenMetadata | null> {
  try {
    const { Contract } = await import('ethers');
    const ERC20_ABI = [
      'function name() view returns (string)',
      'function symbol() view returns (string)',
      'function decimals() view returns (uint8)',
    ];
    
    const contract = new Contract(tokenAddress, ERC20_ABI, provider);
    
    const [name, symbol, decimals] = await Promise.all([
      contract.name(),
      contract.symbol(),
      contract.decimals(),
    ]);
    
    return { name, symbol, decimals };
  } catch (error) {
    console.error('Failed to fetch token metadata:', error);
    return null;
  }
}

export { parseEther, formatEther, parseUnits, formatUnits };

// Extend window type for ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}
