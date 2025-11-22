import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { BrowserProvider, Contract } from 'ethers';
import { connectWallet, getConnectedAddress, checkPreviousConnection } from '@/lib/web3';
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

  const disconnect = () => {
    setProvider(null);
    setAddress(null);
    setDexContract(null);
    setPforkContract(null);
  };

  useEffect(() => {
    // Only listen for MetaMask events, don't auto-connect on page load
    if (typeof window.ethereum !== 'undefined') {
      const handleAccountsChanged = async (accounts: string[]) => {
        if (accounts.length === 0) {
          // User disconnected in MetaMask
          disconnect();
        } else if (address && address.toLowerCase() !== accounts[0].toLowerCase()) {
          // User switched account in MetaMask while we're connected
          const browserProvider = new BrowserProvider(window.ethereum);
          setProvider(browserProvider);
          setAddress(accounts[0]);
          
          try {
            const signer = await browserProvider.getSigner();
            setDexContract(new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, signer));
            setPforkContract(new Contract(PFORK_TOKEN_ADDRESS, ERC20_ABI, signer));
            console.log('Switched to account:', accounts[0]);
          } catch (error) {
            console.error('Failed to update contracts on account change:', error);
          }
        }
      };

      window.ethereum.on('accountsChanged', handleAccountsChanged);

      window.ethereum.on('chainChanged', () => {
        window.location.reload();
      });

      return () => {
        window.ethereum?.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum?.removeListener('chainChanged', () => {});
      };
    }
  }, [address]);

  const connect = async (rpc: string = selectedRpc) => {
    setIsConnecting(true);
    try {
      const browserProvider = await connectWallet(rpc);
      if (browserProvider) {
        const signer = await browserProvider.getSigner();
        const addr = await signer.getAddress();
        
        console.log('Connected to wallet:', addr);
        
        setProvider(browserProvider);
        setAddress(addr);
        setSelectedRpc(rpc);
        
        // Initialize contracts
        setDexContract(new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, signer));
        setPforkContract(new Contract(PFORK_TOKEN_ADDRESS, ERC20_ABI, signer));
      }
    } catch (error) {
      console.error('Connection error:', error);
      throw error;
    } finally {
      setIsConnecting(false);
    }
  };

  // Check for previous connection on mount
  useEffect(() => {
    const checkConnection = async () => {
      try {
        const previousAddr = await checkPreviousConnection();
        if (previousAddr) {
          console.log('Found previous connection, attempting auto-connect...');
          await connect(selectedRpc);
        }
      } catch (error) {
        // Silently fail if no previous connection
        console.log('No previous connection found');
      }
    };

    checkConnection();
  }, []);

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
