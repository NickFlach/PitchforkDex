import { BrowserProvider } from 'ethers';
import { EthereumProvider } from '@walletconnect/ethereum-provider';
import { NEO_X_CHAIN_ID, RPC_ENDPOINTS, DEFAULT_RPC } from '@/config';

export type WalletType = 'metamask' | 'walletconnect';

export interface WalletConnectorConfig {
  chainId: number;
  rpcUrl: string;
}

export interface ConnectedWallet {
  provider: BrowserProvider;
  address: string;
  walletType: WalletType;
}

// Initialize WalletConnect provider
let walletConnectProvider: typeof EthereumProvider.prototype | null = null;

export async function initializeWalletConnect(): Promise<any> {
  if (walletConnectProvider) {
    return walletConnectProvider;
  }

  try {
    walletConnectProvider = await EthereumProvider.init({
      projectId: 'a8f8f3e0e8f8f3e0e8f8f3e0e8f8f3e0', // Default project ID for demo - should be set in env
      chains: [NEO_X_CHAIN_ID],
      showQrModal: true,
      rpcMap: {
        [NEO_X_CHAIN_ID]: DEFAULT_RPC,
      },
      methods: ['eth_sendTransaction', 'eth_signTransaction', 'personal_sign', 'eth_sign'],
      events: ['chainChanged', 'accountsChanged'],
    });

    return walletConnectProvider;
  } catch (error) {
    console.error('Failed to initialize WalletConnect:', error);
    throw error;
  }
}

export async function connectMetaMask(rpcUrl: string = DEFAULT_RPC): Promise<ConnectedWallet> {
  if (typeof window.ethereum === 'undefined') {
    throw new Error('MetaMask not installed. Please install MetaMask extension.');
  }

  try {
    // Request account access
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });

    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts found in MetaMask');
    }

    const address = accounts[0];
    const browserProvider = new BrowserProvider(window.ethereum);

    // Ensure we're on NEO X network
    await ensureNetworkConnected(window.ethereum, rpcUrl);

    console.log('Connected to MetaMask:', address);
    return {
      provider: browserProvider,
      address,
      walletType: 'metamask',
    };
  } catch (error: any) {
    console.error('MetaMask connection failed:', error);
    throw error;
  }
}

export async function connectWalletConnect(rpcUrl: string = DEFAULT_RPC): Promise<ConnectedWallet> {
  try {
    const provider = await initializeWalletConnect();

    // Connect to WalletConnect
    const accounts = await provider.connect();

    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts found in WalletConnect');
    }

    const address = accounts[0];
    const browserProvider = new BrowserProvider(provider);

    // Ensure we're on NEO X network
    await ensureNetworkConnected(provider, rpcUrl);

    console.log('Connected via WalletConnect:', address);
    return {
      provider: browserProvider,
      address,
      walletType: 'walletconnect',
    };
  } catch (error: any) {
    console.error('WalletConnect connection failed:', error);
    throw error;
  }
}

async function ensureNetworkConnected(provider: any, rpcUrl: string): Promise<void> {
  try {
    // Try to switch to NEO X network
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: `0x${NEO_X_CHAIN_ID.toString(16)}` }],
    });
  } catch (switchError: any) {
    // Chain not added, try to add it
    if (switchError.code === 4902) {
      try {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: `0x${NEO_X_CHAIN_ID.toString(16)}`,
            chainName: 'NEO X Mainnet',
            nativeCurrency: {
              name: 'GAS',
              symbol: 'GAS',
              decimals: 18,
            },
            rpcUrls: RPC_ENDPOINTS.map((ep) => ep.url),
            blockExplorerUrls: ['https://xexplorer.neo.org', 'https://neoxscan.ngd.network'],
          }],
        });
      } catch (addError) {
        console.error('Failed to add NEO X network:', addError);
        throw addError;
      }
    } else {
      throw switchError;
    }
  }
}

export async function disconnectWallet(walletType: WalletType): Promise<void> {
  try {
    if (walletType === 'walletconnect' && walletConnectProvider) {
      await walletConnectProvider.disconnect();
      walletConnectProvider = null;
    }
    // MetaMask doesn't have a disconnect method, but we'll clear our state
  } catch (error) {
    console.error('Failed to disconnect wallet:', error);
  }
}

export function getWalletConnectProvider(): any {
  return walletConnectProvider;
}

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const userAgent = navigator.userAgent.toLowerCase();
  return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);
}

export function isMetaMaskInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  // Check if ethereum is available (browser extension or in-app browser)
  return typeof window.ethereum !== 'undefined' && window.ethereum?.isMetaMask === true;
}

export function isMetaMaskMobileAppAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  // On mobile, check if the dapp browser is available (MetaMask app's built-in browser)
  return isMobileDevice() && typeof window.ethereum !== 'undefined' && window.ethereum?.isMetaMask === true;
}

export async function checkMetaMaskConnection(): Promise<string | null> {
  if (!isMetaMaskInstalled()) {
    return null;
  }

  try {
    const accounts = await window.ethereum.request({ method: 'eth_accounts' });
    return accounts && accounts.length > 0 ? accounts[0] : null;
  } catch {
    return null;
  }
}

// Extend window type for ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}
