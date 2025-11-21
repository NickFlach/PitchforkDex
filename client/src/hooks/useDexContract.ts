import { useState, useEffect, useCallback } from 'react';
import { useWeb3 } from '@/contexts/Web3Context';
import { formatUnits, parseUnits } from 'ethers';
import { NATIVE_GAS, PFORK_TOKEN_ADDRESS } from '@/lib/contracts';

export function useDexBalances() {
  const { provider, address, isConnected } = useWeb3();
  const [pforkBalance, setPforkBalance] = useState('0');
  const [gasBalance, setGasBalance] = useState('0');
  const [loading, setLoading] = useState(false);

  const fetchBalances = useCallback(async () => {
    if (!provider || !address) return;
    
    setLoading(true);
    try {
      // Use provider.call for raw contract calls
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      const [pfork, gas] = await Promise.all([
        contract.tokens(PFORK_TOKEN_ADDRESS, address),
        contract.tokens(NATIVE_GAS, address),
      ]);
      
      setPforkBalance(formatUnits(pfork, 18));
      setGasBalance(formatUnits(gas, 18));
    } catch (error) {
      console.error('Failed to fetch balances:', error);
    } finally {
      setLoading(false);
    }
  }, [provider, address]);

  useEffect(() => {
    if (isConnected) {
      fetchBalances();
    }
  }, [isConnected, fetchBalances]);

  return { pforkBalance, gasBalance, loading, refetch: fetchBalances };
}

export function useMakeOrder() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const makeOrder = useCallback(async (
    tokenGet: string,
    amountGet: string,
    tokenGive: string,
    amountGive: string,
    expiry: number = 0,
    allowedTaker: string = '0x0000000000000000000000000000000000000000'
  ) => {
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      const amountGetWei = parseUnits(amountGet, 18);
      const amountGiveWei = parseUnits(amountGive, 18);
      
      const tx = await dexContract.makeOrder(
        tokenGet,
        amountGetWei,
        tokenGive,
        amountGiveWei,
        expiry,
        allowedTaker
      );
      
      await tx.wait();
      return tx;
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  return { makeOrder, loading };
}

export function useFillOrder() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const fillOrder = useCallback(async (orderId: number, amountGetDesired: string) => {
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      const amountWei = parseUnits(amountGetDesired, 18);
      const tx = await dexContract.fillOrder(orderId, amountWei);
      await tx.wait();
      return tx;
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  return { fillOrder, loading };
}

export function useDepositToken() {
  const { dexContract, pforkContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const depositToken = useCallback(async (amount: string, isGas: boolean = false) => {
    if (!dexContract) throw new Error('DEX contract not initialized. Please connect wallet.');
    
    setLoading(true);
    try {
      const amountWei = parseUnits(amount, 18);
      
      if (isGas) {
        console.log(`Depositing ${amount} GAS...`);
        const tx = await dexContract.depositGas({ value: amountWei });
        console.log('Gas deposit tx hash:', tx.hash);
        const receipt = await tx.wait();
        console.log('Gas deposit confirmed:', receipt);
        return tx;
      } else {
        if (!pforkContract) throw new Error('PFORK contract not initialized');
        
        console.log(`Approving ${amount} PFORK for DEX...`);
        const approveTx = await pforkContract.approve(dexContract.target, amountWei);
        console.log('Approve tx hash:', approveTx.hash);
        const approveReceipt = await approveTx.wait();
        console.log('Approval confirmed:', approveReceipt);
        
        console.log(`Depositing ${amount} PFORK to DEX...`);
        const tx = await dexContract.depositToken(PFORK_TOKEN_ADDRESS, amountWei);
        console.log('Deposit tx hash:', tx.hash);
        const receipt = await tx.wait();
        console.log('Deposit confirmed:', receipt);
        return tx;
      }
    } catch (error: any) {
      console.error('Deposit error:', error);
      throw new Error(error?.reason || error?.message || 'Deposit failed');
    } finally {
      setLoading(false);
    }
  }, [dexContract, pforkContract]);

  return { depositToken, loading };
}

export function useWithdrawToken() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const withdrawToken = useCallback(async (token: string, amount: string) => {
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      const amountWei = parseUnits(amount, 18);
      const tx = await dexContract.withdrawToken(token, amountWei);
      await tx.wait();
      return tx;
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  return { withdrawToken, loading };
}

export function useOrderBook() {
  const { provider, isConnected } = useWeb3();
  const [orderCount, setOrderCount] = useState(0);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!provider) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      const count = await contract.orderCount();
      setOrderCount(Number(count));
      
      // Fetch last 20 orders
      const orderPromises = [];
      const start = Math.max(1, Number(count) - 19);
      for (let i = start; i <= Number(count); i++) {
        orderPromises.push(contract.orders(i));
      }
      
      const orderResults = await Promise.all(orderPromises);
      setOrders(orderResults);
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (isConnected) {
      fetchOrders();
    }
  }, [isConnected, fetchOrders]);

  return { orderCount, orders, loading, refetch: fetchOrders };
}
