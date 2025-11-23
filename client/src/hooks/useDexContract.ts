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
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      console.log('Fetching balances for address:', address);
      console.log('DEX Contract address:', DEX_CONTRACT_ADDRESS);
      
      // Check if contract is deployed
      const code = await provider.getCode(DEX_CONTRACT_ADDRESS);
      if (code === '0x') {
        console.error('DEX contract not deployed at', DEX_CONTRACT_ADDRESS);
        throw new Error(`Contract not deployed at ${DEX_CONTRACT_ADDRESS.slice(0,10)}...`);
      }
      
      const [pfork, gas] = await Promise.all([
        contract.tokens(PFORK_TOKEN_ADDRESS, address),
        contract.tokens(NATIVE_GAS, address),
      ]);
      
      console.log('Balances fetched - PFORK:', pfork.toString(), 'GAS:', gas.toString());
      setPforkBalance(formatUnits(pfork, 18));
      setGasBalance(formatUnits(gas, 18));
    } catch (error: any) {
      console.error('Failed to fetch balances:', error?.message || error);
      setPforkBalance('0');
      setGasBalance('0');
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

export function useTokenBalance(tokenAddress: string) {
  const { provider, address, isConnected } = useWeb3();
  const [balance, setBalance] = useState('0');
  const [loading, setLoading] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!provider || !address || !tokenAddress) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      const bal = await contract.tokens(tokenAddress, address);
      setBalance(formatUnits(bal, 18));
    } catch (error: any) {
      console.error('Failed to fetch balance for token:', tokenAddress, error);
      setBalance('0');
    } finally {
      setLoading(false);
    }
  }, [provider, address, tokenAddress]);

  useEffect(() => {
    if (isConnected && tokenAddress) {
      fetchBalance();
    }
  }, [isConnected, fetchBalance, tokenAddress]);

  return { balance, loading, refetch: fetchBalance };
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

export function useCancelOrder() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const cancelOrder = useCallback(async (orderId: number) => {
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      const tx = await dexContract.cancelOrder(orderId);
      await tx.wait();
      return tx;
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  return { cancelOrder, loading };
}

export function useDepositToken() {
  const { dexContract, pforkContract, provider } = useWeb3();
  const [loading, setLoading] = useState(false);

  const depositToken = useCallback(async (amount: string, isGas: boolean = false) => {
    if (!dexContract) throw new Error('DEX contract not initialized. Please connect wallet.');
    if (!provider) throw new Error('Provider not initialized.');
    
    setLoading(true);
    try {
      // Verify contract is deployed
      const code = await provider.getCode(dexContract.target);
      if (code === '0x') {
        throw new Error(`DEX contract not deployed at ${dexContract.target}`);
      }
      
      const amountWei = parseUnits(amount, 18);
      
      if (isGas) {
        console.log(`Depositing ${amount} GAS to ${dexContract.target}...`);
        console.log('Amount in wei:', amountWei.toString());
        
        const tx = await dexContract.depositGas({ value: amountWei, gasLimit: 150000 });
        console.log('Gas deposit tx hash:', tx.hash);
        const receipt = await tx.wait();
        console.log('Gas deposit confirmed:', receipt);
        
        if (!receipt) {
          throw new Error('Transaction failed or was reverted');
        }
        return tx;
      } else {
        if (!pforkContract) throw new Error('PFORK contract not initialized');
        
        console.log(`Approving ${amount} PFORK for DEX at ${dexContract.target}...`);
        const approveTx = await pforkContract.approve(dexContract.target, amountWei);
        console.log('Approve tx hash:', approveTx.hash);
        const approveReceipt = await approveTx.wait();
        console.log('Approval confirmed:', approveReceipt);
        
        if (!approveReceipt) {
          throw new Error('Approval failed or was reverted');
        }
        
        console.log(`Depositing ${amount} PFORK to DEX...`);
        const tx = await dexContract.depositToken(PFORK_TOKEN_ADDRESS, amountWei, { gasLimit: 200000 });
        console.log('Deposit tx hash:', tx.hash);
        const receipt = await tx.wait();
        console.log('Deposit confirmed:', receipt);
        
        if (!receipt) {
          throw new Error('Deposit transaction failed or was reverted');
        }
        return tx;
      }
    } catch (error: any) {
      console.error('Deposit error:', error);
      const errorMsg = error?.reason || error?.message || error?.shortMessage || 'Deposit failed';
      throw new Error(errorMsg);
    } finally {
      setLoading(false);
    }
  }, [dexContract, pforkContract, provider]);

  return { depositToken, loading };
}

export function useWithdrawToken() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const withdrawToken = useCallback(async (token: string, amount: string) => {
    if (!dexContract) throw new Error('DEX contract not initialized');
    if (typeof dexContract.withdrawToken !== 'function') {
      throw new Error('withdrawToken is not available on the contract');
    }
    
    setLoading(true);
    try {
      const amountWei = parseUnits(amount, 18);
      console.log(`Withdrawing ${amount} of token ${token}...`);
      const tx = await dexContract.withdrawToken(token, amountWei, { gasLimit: 200000 });
      console.log('Withdraw tx hash:', tx.hash);
      const receipt = await tx.wait();
      console.log('Withdraw confirmed:', receipt);
      return tx;
    } catch (error: any) {
      console.error('Withdraw error:', error);
      throw error;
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
      // Convert BigInt fields to proper values
      const normalizedOrders = orderResults.map((order: any) => ({
        id: Number(order.id || 0),
        trader: order.trader,
        tokenGet: order.tokenGet,
        amountGet: order.amountGet,
        tokenGive: order.tokenGive,
        amountGive: order.amountGive,
        timestamp: Number(order.timestamp || 0),
        isFilled: Boolean(order.isFilled), // Ensure this is a boolean
        amountFilled: order.amountFilled,
        expiry: Number(order.expiry || 0),
        allowedTaker: order.allowedTaker,
      }));
      
      console.log(`Fetched ${orderResults.length} orders from contract. Open orders:`, normalizedOrders.filter((o: any) => !o.isFilled).length);
      setOrders(normalizedOrders);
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

export function useVerifyToken() {
  const { dexContract } = useWeb3();
  const [loading, setLoading] = useState(false);

  const verifyToken = useCallback(async (tokenAddress: string, verified: boolean = true) => {
    if (!dexContract) throw new Error('Contract not initialized');
    
    setLoading(true);
    try {
      console.log(`Verifying token ${tokenAddress} = ${verified}`);
      const tx = await dexContract.verifyToken(tokenAddress, verified);
      console.log('Verify tx hash:', tx.hash);
      const receipt = await tx.wait();
      console.log('Verify confirmed:', receipt);
      return tx;
    } finally {
      setLoading(false);
    }
  }, [dexContract]);

  return { verifyToken, loading };
}

export function useTradeHistory() {
  const { provider, isConnected } = useWeb3();
  const [trades, setTrades] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchTrades = useCallback(async () => {
    if (!provider) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract, id } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      // Fetch Trade events from the last 1000 blocks
      const currentBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(0, currentBlock - 1000);
      
      // Get Trade event signature - Trade(address indexed trader, bool isBuy, uint256 price, uint256 amount)
      const tradeEventSignature = id('Trade(address,bool,uint256,uint256)');
      const tradeEvents = await provider.getLogs({
        address: DEX_CONTRACT_ADDRESS,
        topics: [tradeEventSignature],
        fromBlock,
        toBlock: 'latest'
      });
      
      // Parse events
      const parsedTrades: any[] = [];
      for (const log of tradeEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'Trade') {
            const blockTime = await provider.getBlock(log.blockNumber);
            const timestamp = blockTime?.timestamp || 0;
            const date = new Date(timestamp * 1000);
            const time = date.toLocaleTimeString();
            
            const trade = {
              id: log.transactionHash,
              price: parseFloat(formatUnits(parsed.args?.price || 0, 18)),
              amount: parseFloat(formatUnits(parsed.args?.amount || 0, 18)),
              time,
              type: parsed.args?.isBuy ? 'buy' : 'sell',
              trader: parsed.args?.trader,
              timestamp,
            };
            parsedTrades.push(trade);
          }
        } catch (err) {
          console.log('Error parsing trade event:', err);
        }
      }
      
      // Sort by timestamp, most recent first, keep last 20
      setTrades(parsedTrades.sort((a, b) => b.timestamp - a.timestamp).slice(0, 20));
    } catch (error) {
      console.error('Failed to fetch trades:', error);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (isConnected) {
      fetchTrades();
      // Refresh every 10 seconds
      const interval = setInterval(fetchTrades, 10000);
      return () => clearInterval(interval);
    }
  }, [isConnected, fetchTrades]);

  return { trades, loading, refetch: fetchTrades };
}

export function useDepositHistory() {
  const { provider, address, isConnected } = useWeb3();
  const [deposits, setDeposits] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchDeposits = useCallback(async () => {
    if (!provider || !address) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract, id } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      // Fetch DepositToken and DepositGas events from contract deployment (or last 100k blocks)
      const currentBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(0, currentBlock - 100000);
      
      // Get event signatures
      const depositTokenSig = id('DepositToken(address,address,uint256)');
      const depositGasSig = id('DepositGas(address,uint256)');
      
      const [depositTokenEvents, depositGasEvents] = await Promise.all([
        provider.getLogs({
          address: DEX_CONTRACT_ADDRESS,
          topics: [depositTokenSig, null, null],
          fromBlock,
          toBlock: 'latest'
        }),
        provider.getLogs({
          address: DEX_CONTRACT_ADDRESS,
          topics: [depositGasSig, null, null],
          fromBlock,
          toBlock: 'latest'
        })
      ]);
      
      const depositHistory: any[] = [];
      
      // Parse DepositToken events
      for (const log of depositTokenEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'DepositToken') {
            const user = parsed.args?.user;
            if (user?.toLowerCase() === address.toLowerCase()) {
              const blockTime = await provider.getBlock(log.blockNumber);
              const timestamp = blockTime?.timestamp || 0;
              const date = new Date(timestamp * 1000);
              const time = date.toLocaleTimeString();
              
              depositHistory.push({
                id: log.transactionHash,
                token: parsed.args?.token,
                amount: parseFloat(formatUnits(parsed.args?.amount || 0, 18)),
                type: 'PFORK',
                time,
                timestamp,
                txHash: log.transactionHash,
              });
            }
          }
        } catch (err) {
          console.log('Error parsing deposit token event:', err);
        }
      }
      
      // Parse DepositGas events
      for (const log of depositGasEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'DepositGas') {
            const user = parsed.args?.user;
            if (user?.toLowerCase() === address.toLowerCase()) {
              const blockTime = await provider.getBlock(log.blockNumber);
              const timestamp = blockTime?.timestamp || 0;
              const date = new Date(timestamp * 1000);
              const time = date.toLocaleTimeString();
              
              depositHistory.push({
                id: log.transactionHash,
                amount: parseFloat(formatUnits(parsed.args?.amount || 0, 18)),
                type: 'GAS',
                time,
                timestamp,
                txHash: log.transactionHash,
              });
            }
          }
        } catch (err) {
          console.log('Error parsing deposit gas event:', err);
        }
      }
      
      // Sort by timestamp, most recent first
      setDeposits(depositHistory.sort((a, b) => b.timestamp - a.timestamp).slice(0, 50));
    } catch (error) {
      console.error('Failed to fetch deposit history:', error);
    } finally {
      setLoading(false);
    }
  }, [provider, address]);

  useEffect(() => {
    if (isConnected && address) {
      fetchDeposits();
      const interval = setInterval(fetchDeposits, 15000);
      return () => clearInterval(interval);
    }
  }, [isConnected, address, fetchDeposits]);

  return { deposits, loading, refetch: fetchDeposits };
}

export function useWithdrawalHistory() {
  const { provider, address, isConnected } = useWeb3();
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchWithdrawals = useCallback(async () => {
    if (!provider || !address) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract, id } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      // Fetch WithdrawToken and WithdrawGas events from contract deployment (or last 100k blocks)
      const currentBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(0, currentBlock - 100000);
      
      // Get event signatures
      const withdrawTokenSig = id('WithdrawToken(address,address,uint256)');
      const withdrawGasSig = id('WithdrawGas(address,uint256)');
      
      const [withdrawTokenEvents, withdrawGasEvents] = await Promise.all([
        provider.getLogs({
          address: DEX_CONTRACT_ADDRESS,
          topics: [withdrawTokenSig, null, null],
          fromBlock,
          toBlock: 'latest'
        }),
        provider.getLogs({
          address: DEX_CONTRACT_ADDRESS,
          topics: [withdrawGasSig, null, null],
          fromBlock,
          toBlock: 'latest'
        })
      ]);
      
      const withdrawalHistory: any[] = [];
      
      // Parse WithdrawToken events
      for (const log of withdrawTokenEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'WithdrawToken') {
            const user = parsed.args?.user;
            if (user?.toLowerCase() === address.toLowerCase()) {
              const blockTime = await provider.getBlock(log.blockNumber);
              const timestamp = blockTime?.timestamp || 0;
              const date = new Date(timestamp * 1000);
              const time = date.toLocaleTimeString();
              
              withdrawalHistory.push({
                id: log.transactionHash,
                token: parsed.args?.token,
                amount: parseFloat(formatUnits(parsed.args?.amount || 0, 18)),
                type: 'PFORK',
                time,
                timestamp,
                txHash: log.transactionHash,
              });
            }
          }
        } catch (err) {
          console.log('Error parsing withdrawal token event:', err);
        }
      }
      
      // Parse WithdrawGas events
      for (const log of withdrawGasEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'WithdrawGas') {
            const user = parsed.args?.user;
            if (user?.toLowerCase() === address.toLowerCase()) {
              const blockTime = await provider.getBlock(log.blockNumber);
              const timestamp = blockTime?.timestamp || 0;
              const date = new Date(timestamp * 1000);
              const time = date.toLocaleTimeString();
              
              withdrawalHistory.push({
                id: log.transactionHash,
                amount: parseFloat(formatUnits(parsed.args?.amount || 0, 18)),
                type: 'GAS',
                time,
                timestamp,
                txHash: log.transactionHash,
              });
            }
          }
        } catch (err) {
          console.log('Error parsing withdrawal gas event:', err);
        }
      }
      
      // Sort by timestamp, most recent first
      setWithdrawals(withdrawalHistory.sort((a, b) => b.timestamp - a.timestamp).slice(0, 50));
    } catch (error) {
      console.error('Failed to fetch withdrawal history:', error);
    } finally {
      setLoading(false);
    }
  }, [provider, address]);

  useEffect(() => {
    if (isConnected && address) {
      fetchWithdrawals();
      const interval = setInterval(fetchWithdrawals, 15000);
      return () => clearInterval(interval);
    }
  }, [isConnected, address, fetchWithdrawals]);

  return { withdrawals, loading, refetch: fetchWithdrawals };
}

export function usePriceHistory() {
  const { provider, isConnected } = useWeb3();
  const [priceData, setPriceData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchPriceHistory = useCallback(async () => {
    if (!provider) return;
    
    setLoading(true);
    try {
      const { DEX_CONTRACT_ADDRESS } = await import('@/config');
      const { DEX_ABI } = await import('@/lib/contracts');
      const { Contract, id } = await import('ethers');
      
      const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
      
      // Fetch Trade events from the last 1000 blocks
      const currentBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(0, currentBlock - 1000);
      
      // Get Trade event signature - Trade(address indexed trader, bool isBuy, uint256 price, uint256 amount)
      const tradeEventSignature = id('Trade(address,bool,uint256,uint256)');
      const tradeEvents = await provider.getLogs({
        address: DEX_CONTRACT_ADDRESS,
        topics: [tradeEventSignature],
        fromBlock,
        toBlock: 'latest'
      });
      
      // Aggregate prices with timestamps
      const pricePoints: any[] = [];
      for (const log of tradeEvents) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === 'Trade') {
            const blockTime = await provider.getBlock(log.blockNumber);
            const timestamp = blockTime?.timestamp || 0;
            
            const price = parseFloat(formatUnits(parsed.args?.price || 0, 18));
            pricePoints.push({
              time: timestamp,
              value: price,
            });
          }
        } catch (err) {
          console.log('Error parsing price event:', err);
        }
      }
      
      // Sort by time and deduplicate - keep one price point every minute
      pricePoints.sort((a, b) => a.time - b.time);
      const aggregated: any[] = [];
      let lastTime = 0;
      
      pricePoints.forEach((point) => {
        if (point.time - lastTime >= 60) { // 1 minute intervals
          aggregated.push(point);
          lastTime = point.time;
        }
      });
      
      // If no trades, show current bid-ask midpoint
      if (aggregated.length === 0) {
        const orderCount = await contract.orderCount();
        if (orderCount > 0) {
          const lastOrder = await contract.orders(orderCount);
          const price = parseFloat(formatUnits(lastOrder.amountGet || 0, 18)) / parseFloat(formatUnits(lastOrder.amountGive || 1, 18));
          aggregated.push({
            time: Math.floor(Date.now() / 1000),
            value: price || 0.0040,
          });
        }
      }
      
      // Ensure at least 50 points for chart
      while (aggregated.length < 50) {
        const lastValue = aggregated.length > 0 ? aggregated[aggregated.length - 1].value : 0.0040;
        const variation = (Math.random() - 0.5) * 0.0002;
        aggregated.push({
          time: aggregated.length > 0 ? aggregated[aggregated.length - 1].time + 60 : Math.floor(Date.now() / 1000) - 3000,
          value: Math.max(0, lastValue + variation),
        });
      }
      
      // Trim to last 50 points
      setPriceData(aggregated.slice(-50));
    } catch (error) {
      console.error('Failed to fetch price history:', error);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (isConnected) {
      fetchPriceHistory();
      // Refresh every 15 seconds
      const interval = setInterval(fetchPriceHistory, 15000);
      return () => clearInterval(interval);
    }
  }, [isConnected, fetchPriceHistory]);

  return { priceData, loading, refetch: fetchPriceHistory };
}
