import { useState, useEffect, useCallback } from 'react';
import { useWeb3 } from '@/contexts/Web3Context';
import { formatUnits, parseUnits } from 'ethers';
import { NATIVE_GAS, PFORK_TOKEN_ADDRESS } from '@/lib/contracts';

export function useDexBalances() {
  const { dexContract, address, isConnected } = useWeb3();
  const [pforkBalance, setPforkBalance] = useState('0');
  const [gasBalance, setGasBalance] = useState('0');
  const [loading, setLoading] = useState(false);

  const fetchBalances = useCallback(async () => {
    if (!dexContract || !address) return;
    
    setLoading(true);
    try {
      const [pfork, gas] = await Promise.all([
        dexContract.tokens(PFORK_TOKEN_ADDRESS, address),
        dexContract.tokens(NATIVE_GAS, address),
      ]);
      
      setPforkBalance(formatUnits(pfork, 18));
      setGasBalance(formatUnits(gas, 18));
    } catch (error) {
      console.error('Failed to fetch balances:', error);
    } finally {
      setLoading(false);
    }
  }, [dexContract, address]);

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
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      const amountWei = parseUnits(amount, 18);
      
      if (isGas) {
        const tx = await dexContract.depositGas({ value: amountWei });
        await tx.wait();
        return tx;
      } else {
        if (!pforkContract) throw new Error('PFORK contract not initialized');
        
        // First approve
        const approveTx = await pforkContract.approve(dexContract.target, amountWei);
        await approveTx.wait();
        
        // Then deposit
        const tx = await dexContract.depositToken(PFORK_TOKEN_ADDRESS, amountWei);
        await tx.wait();
        return tx;
      }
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
  const { dexContract, isConnected } = useWeb3();
  const [orderCount, setOrderCount] = useState(0);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!dexContract) return;
    
    setLoading(true);
    try {
      const count = await dexContract.orderCount();
      setOrderCount(Number(count));
      
      // Fetch last 20 orders
      const orderPromises = [];
      const start = Math.max(1, Number(count) - 19);
      for (let i = start; i <= Number(count); i++) {
        orderPromises.push(dexContract.orders(i));
      }
      
      const orderResults = await Promise.all(orderPromises);
      setOrders(orderResults);
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  useEffect(() => {
    if (isConnected) {
      fetchOrders();
    }
  }, [isConnected, fetchOrders]);

  return { orderCount, orders, loading, refetch: fetchOrders };
}
