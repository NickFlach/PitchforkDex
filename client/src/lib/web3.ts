import { BrowserProvider, JsonRpcProvider, Contract, parseEther, formatEther, parseUnits, formatUnits, ZeroAddress } from 'ethers';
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
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    
    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts found in wallet');
    }
    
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
    throw error;
  }
}

export async function checkPreviousConnection(): Promise<string | null> {
  if (typeof window.ethereum === 'undefined') {
    return null;
  }

  try {
    // This doesn't prompt the user - it just checks if they already approved the app
    const accounts = await window.ethereum.request({ method: 'eth_accounts' });
    return accounts && accounts.length > 0 ? accounts[0] : null;
  } catch {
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
    
    console.log('Fetching metadata for token:', tokenAddress);
    const contract = new Contract(tokenAddress, ERC20_ABI, provider);
    
    try {
      const [name, symbol, decimals] = await Promise.all([
        contract.name().catch(() => null),
        contract.symbol().catch(() => null),
        contract.decimals().catch(() => 18),
      ]);
      
      if (name && symbol) {
        console.log('Token metadata fetched:', { name, symbol, decimals });
        return { name, symbol, decimals };
      }
    } catch (e) {
      console.log('Direct call failed, trying implementation address...');
    }
    
    // Try to get implementation address (for proxy contracts)
    try {
      const PROXY_ABI = [
        'function implementation() view returns (address)',
        'function _implementation() view returns (address)',
      ];
      const proxyContract = new Contract(tokenAddress, PROXY_ABI, provider);
      
      let implementationAddress: string | null = null;
      try {
        implementationAddress = await proxyContract.implementation();
      } catch {
        try {
          implementationAddress = await proxyContract._implementation();
        } catch {
          // Try checking storage slot 0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5ef5cf2cc5a3a5da81a (EIP-1967)
          const IMPLEMENTATION_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
          try {
            const storageValue = await provider.getStorage(tokenAddress, IMPLEMENTATION_SLOT);
            if (storageValue && storageValue !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
              implementationAddress = '0x' + storageValue.slice(-40);
              console.log('Found implementation address from storage:', implementationAddress);
            }
          } catch {
            // Fallback failed
          }
        }
      }
      
      if (implementationAddress && implementationAddress !== ZeroAddress) {
        console.log('Trying implementation address:', implementationAddress);
        const implContract = new Contract(implementationAddress, ERC20_ABI, provider);
        
        const [name, symbol, decimals] = await Promise.all([
          implContract.name().catch(() => null),
          implContract.symbol().catch(() => null),
          implContract.decimals().catch(() => 18),
        ]);
        
        if (name && symbol) {
          console.log('Token metadata from implementation:', { name, symbol, decimals });
          return { name, symbol, decimals };
        }
      }
    } catch (e) {
      console.log('Proxy lookup failed:', e);
    }
    
    // Fallback: return null and let UI handle it
    console.warn('Could not fetch token metadata for:', tokenAddress);
    return null;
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
