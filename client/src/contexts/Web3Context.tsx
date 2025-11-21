import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { BrowserProvider, Contract } from 'ethers';
import { connectWallet, getConnectedAddress } from '@/lib/web3';
import { DEX_CONTRACT_ADDRESS, PFORK_TOKEN_ADDRESS, DEFAULT_RPC } from '@/config';
import { DEX_ABI, ERC20_ABI } from '@/lib/contracts';

interface Web3ContextType {
  provider: BrowserProvider | null;
  address: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  connect: (rpc?: string) => Promise<void>;
  disconnect: () => void;
  dexContract: Contract | null;
  pforkContract: Contract | null;
  selectedRpc: string;
  setSelectedRpc: (rpc: string) => void;
}

const Web3Context = createContext<Web3ContextType | undefined>(undefined);

export function Web3Provider({ children }: { children: ReactNode }) {
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [dexContract, setDexContract] = useState<Contract | null>(null);
  const [pforkContract, setPforkContract] = useState<Contract | null>(null);
  const [selectedRpc, setSelectedRpc] = useState<string>(DEFAULT_RPC);

  useEffect(() => {
    // Check if already connected (don't auto-request if not connected)
    const checkConnection = async () => {
      if (typeof window.ethereum === 'undefined') return;
      
      try {
        const accounts = await window.ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          const browserProvider = new BrowserProvider(window.ethereum);
          setProvider(browserProvider);
          setAddress(accounts[0]);
          
          // Initialize contracts
          const signer = await browserProvider.getSigner();
          setDexContract(new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, signer));
          setPforkContract(new Contract(PFORK_TOKEN_ADDRESS, ERC20_ABI, signer));
        }
      } catch (error) {
        console.error('Connection check failed:', error);
      }
    };
    
    checkConnection();

    // Listen for account changes
    if (typeof window.ethereum !== 'undefined') {
      window.ethereum.on('accountsChanged', (accounts: string[]) => {
        if (accounts.length === 0) {
          disconnect();
        } else {
          setAddress(accounts[0]);
        }
      });

      window.ethereum.on('chainChanged', () => {
        window.location.reload();
      });
    }
  }, []);

  const connect = async (rpc: string = selectedRpc) => {
    setIsConnecting(true);
    try {
      const browserProvider = await connectWallet(rpc);
      if (browserProvider) {
        const signer = await browserProvider.getSigner();
        const addr = await signer.getAddress();
        
        setProvider(browserProvider);
        setAddress(addr);
        setSelectedRpc(rpc);
        
        // Initialize contracts
        setDexContract(new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, signer));
        setPforkContract(new Contract(PFORK_TOKEN_ADDRESS, ERC20_ABI, signer));
      }
    } catch (error) {
      console.error('Connection error:', error);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnect = () => {
    setProvider(null);
    setAddress(null);
    setDexContract(null);
    setPforkContract(null);
  };

  return (
    <Web3Context.Provider
      value={{
        provider,
        address,
        isConnected: !!address,
        isConnecting,
        connect,
        disconnect,
        dexContract,
        pforkContract,
        selectedRpc,
        setSelectedRpc,
      }}
    >
      {children}
    </Web3Context.Provider>
  );
}

export function useWeb3() {
  const context = useContext(Web3Context);
  if (context === undefined) {
    throw new Error('useWeb3 must be used within a Web3Provider');
  }
  return context;
}
