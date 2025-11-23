import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { formatUnits } from "ethers";
import { ArrowRightLeft, ArrowDownLeft, ArrowUpRight, TrendingUp, History, Wallet, AlertTriangle, Radio, BookOpen, ShieldAlert, ChevronUp, ChevronDown, Zap, Settings, Clock, Lock, Droplet, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { createChart } from 'lightweight-charts';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import TokenManager from "./TokenManager";
import { WalletSelector } from "@/components/WalletSelector";
import { DEX_CONTRACT_ADDRESS, EXPLORER_URL, RPC_ENDPOINTS } from "@/config";
import { NATIVE_GAS, PFORK_TOKEN_ADDRESS } from "@/lib/contracts";
import { useWeb3 } from "@/contexts/Web3Context";
import { isMetaMaskInstalled, isMobileDevice } from "@/lib/walletConnector";
import { useDexBalances, useOrderBook, useMakeOrder, useFillOrder, useCancelOrder, useDepositToken, useWithdrawToken, useTradeHistory, usePriceHistory, useTokenBalance, useDepositHistory, useWithdrawalHistory } from "@/hooks/useDexContract";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Clear any cached phantom orders from localStorage on mount
if (typeof window !== 'undefined') {
  // Remove cached orders that might be causing ghost entries
  localStorage.removeItem('orderbook_cache');
  localStorage.removeItem('phantom_orders');
}

// TradingView chart will be populated with real trade data

const NEWS_TICKER = [
  "NEO X MAINNET STABLE",
  "BLOCK 8,942,112 VALIDATED",
  "ANTI-MEV SHIELD ACTIVE",
  "JUSTICE IS DECENTRALIZED",
  "PFORK LIQUIDITY RISING",
  "THE REVOLUTION WILL BE TOKENIZED"
];

// Helper to get token symbol by address
function getTokenSymbol(address: string, tokens: any[], fallback: string = "???"): string {
  const token = tokens.find(t => t.address?.toLowerCase() === address?.toLowerCase());
  return token?.symbol || fallback;
}

// Base tokens that can trade with any token
function isBaseToken(address: string): boolean {
  return address.toLowerCase() === PFORK_TOKEN_ADDRESS.toLowerCase() || 
         address.toLowerCase() === NATIVE_GAS.toLowerCase();
}

// Generate all valid trading pairs from available tokens
function generatePairs(allTokens: any[]): string[] {
  const pairs: string[] = [];
  const baseTokenAddresses = [PFORK_TOKEN_ADDRESS, NATIVE_GAS];
  
  allTokens.forEach((token) => {
    // GAS pairs: GAS/PFORK, GAS/token (except if token is PFORK or GAS)
    if (!isBaseToken(token.address)) {
      pairs.push(`${NATIVE_GAS}/${token.address}`);
    }
    
    // PFORK pairs: PFORK/GAS, PFORK/token (except if token is GAS or PFORK)
    if (!isBaseToken(token.address)) {
      pairs.push(`${PFORK_TOKEN_ADDRESS}/${token.address}`);
    }
  });
  
  // Add the primary pair GAS/PFORK if not already present
  if (!pairs.includes(`${NATIVE_GAS}/${PFORK_TOKEN_ADDRESS}`)) {
    pairs.unshift(`${NATIVE_GAS}/${PFORK_TOKEN_ADDRESS}`);
  }
  
  return pairs;
}

// Get token1 and token2 from pair string
function getPairTokens(pair: string): [string, string] {
  const [token1, token2] = pair.split('/');
  return [token1, token2];
}

export default function Dex() {
  const [, setLocation] = useLocation();
  const { address, isConnected, isConnecting, connect, disconnect, selectedRpc, setSelectedRpc, provider, walletType } = useWeb3();
  const { pforkBalance, gasBalance, refetch: refetchBalances } = useDexBalances();
  const { orders: orderBookData, loading: ordersLoading, refetch: refetchOrderBook } = useOrderBook();
  const { trades: tradeHistoryData, loading: tradesLoading, refetch: refetchTrades } = useTradeHistory();
  const { priceData: chartData, loading: chartLoading, refetch: refetchChart } = usePriceHistory();
  const { deposits: depositHistory, loading: depositsLoading, refetch: refetchDeposits } = useDepositHistory();
  const { withdrawals: withdrawalHistory, loading: withdrawalsLoading, refetch: refetchWithdrawals } = useWithdrawalHistory();
  const { makeOrder: contractMakeOrder, loading: makeOrderLoading } = useMakeOrder();
  const { fillOrder: contractFillOrder, loading: fillOrderLoading } = useFillOrder();
  const { cancelOrder: contractCancelOrder, loading: cancelOrderLoading } = useCancelOrder();
  const { depositToken, loading: depositLoading } = useDepositToken();
  const { withdrawToken, loading: withdrawLoading } = useWithdrawToken();
  
  // TradingView chart ref
  const chartContainerRef = React.useRef<HTMLDivElement>(null);
  const [chartInstance, setChartInstance] = React.useState<any>(null);
  
  const [payAmount, setPayAmount] = useState("");
  const [receiveAmount, setReceiveAmount] = useState("");
  const [customPrice, setCustomPrice] = useState("0.0040");
  const [depositGasAmount, setDepositGasAmount] = useState("");
  const [depositPforkAmount, setDepositPforkAmount] = useState("");
  const [withdrawGasAmount, setWithdrawGasAmount] = useState("");
  const [withdrawPforkAmount, setWithdrawPforkAmount] = useState("");
  const [tickerIndex, setTickerIndex] = useState(0);
  const [showDisconnect, setShowDisconnect] = useState(false);
  const [showWalletSelector, setShowWalletSelector] = useState(false);
  
  // Token switching state
  const [availableTokens, setAvailableTokens] = useState<any[]>([]);
  const [selectedPair, setSelectedPair] = useState(`${NATIVE_GAS}/${PFORK_TOKEN_ADDRESS}`);
  const [isReversed, setIsReversed] = useState(false);
  const [tokensLoading, setTokensLoading] = useState(false);
  
  // Derive get/give tokens from selected pair and direction
  const [selectedGetToken, selectedGiveToken] = useMemo(() => {
    const [token1, token2] = getPairTokens(selectedPair);
    return isReversed ? [token2, token1] : [token1, token2];
  }, [selectedPair, isReversed]);
  
  // Load available tokens on mount
  useEffect(() => {
    const loadTokens = async () => {
      setTokensLoading(true);
      try {
        const res = await fetch("/api/tokens");
        if (res.ok) {
          const tokens = await res.json();
          setAvailableTokens(tokens);
        }
      } catch (error) {
        console.error("Failed to load tokens:", error);
      } finally {
        setTokensLoading(false);
      }
    };
    loadTokens();
  }, []);

  // Fetch balances for selected tokens
  const { balance: selectedGiveTokenBalance, refetch: refetchGiveTokenBalance } = useTokenBalance(selectedGiveToken);
  const { balance: selectedGetTokenBalance, refetch: refetchGetTokenBalance } = useTokenBalance(selectedGetToken);
  
  // Handler to flip direction
  const handleFlipDirection = () => {
    setIsReversed(!isReversed);
  };
  
  // Advanced Order Settings
  const [orderExpiry, setOrderExpiry] = useState("");
  const [isPrivateOrder, setIsPrivateOrder] = useState(false);
  const [privateTakerAddress, setPrivateTakerAddress] = useState("");
  
  // Order type toggle
  const [orderType, setOrderType] = useState<"limit" | "market">("limit");
  
  // Track which tab is active (buy or sell)
  const [activeOrderTab, setActiveOrderTab] = useState<"buy" | "sell">("buy");
  
  // Track current tabs value for programmatic control
  const [tabsValue, setTabsValue] = useState("deposit");
  
  // Track which view in the right panel (market trades vs orders)
  const [rightPanelView, setRightPanelView] = useState<"trades" | "orders" | "deposits" | "withdrawals">("trades");
  
  // Get all user's orders (both open and filled)
  const userOrders = useMemo(() => {
    if (!orderBookData || !address) return [];
    const filtered = orderBookData.filter((order: any) => {
      const isUserOrder = order.trader?.toLowerCase() === address.toLowerCase();
      return isUserOrder;
    }).map((order: any) => {
      // Use PFORK as fixed reference: if you're GETTING PFORK, it's a BUY order
      // If you're GIVING PFORK, it's a SELL order
      const isBuyingPfork = order.tokenGet.toLowerCase() === PFORK_TOKEN_ADDRESS.toLowerCase();
      const isSellingPfork = order.tokenGive.toLowerCase() === PFORK_TOKEN_ADDRESS.toLowerCase();
      
      let type = 'unknown';
      let amount = 0;
      let price = 0;
      
      if (isBuyingPfork) {
        // Buying PFORK (selling GAS or other token)
        type = 'buy';
        amount = parseFloat(formatUnits(order.amountGet, 18)); // Amount of PFORK
        price = parseFloat(formatUnits(order.amountGive, 18)) / amount; // GAS per PFORK
      } else if (isSellingPfork) {
        // Selling PFORK (buying GAS or other token)
        type = 'sell';
        amount = parseFloat(formatUnits(order.amountGive, 18)); // Amount of PFORK given
        price = parseFloat(formatUnits(order.amountGet, 18)) / amount; // Token received per PFORK
      }
      
      return {
        id: order.id,
        type,
        amount,
        price: isNaN(price) ? 0 : price,
        expiry: order.expiry ? Number(order.expiry) : 0,
        private: order.allowedTaker && order.allowedTaker.toLowerCase() !== '0x0000000000000000000000000000000000000000',
        isFilled: order.isFilled,
        amountFilled: parseFloat(formatUnits(order.amountFilled || 0, 18)),
      };
    });
    
    console.log(`User orders for ${address}:`, filtered.length, 'Open:', filtered.filter(o => !o.isFilled).length, 'Filled:', filtered.filter(o => o.isFilled).length);
    return filtered;
  }, [orderBookData, address]);

  // Handle cancel order
  const handleCancelOrder = async (orderId: number) => {
    try {
      await contractCancelOrder(orderId);
      toast({
        title: "Order Cancelled",
        description: `Order #${orderId} has been cancelled`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
      setTimeout(() => refetchOrderBook(), 1500);
    } catch (error: any) {
      toast({
        title: "Cancel Failed",
        description: error?.message || "Failed to cancel order",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };
  
  // Current market price from last filled order for selected pair
  const CURRENT_PRICE = useMemo(() => {
    if (!orderBookData || orderBookData.length === 0) {
      console.log('No orderbook data for price calculation');
      return 0;
    }
    
    console.log(`Calculating price. Looking for pair: tokenGet=${selectedGetToken?.slice(0,6)}, tokenGive=${selectedGiveToken?.slice(0,6)}`);
    console.log(`Total orders: ${orderBookData.length}`);
    
    // Find filled orders for the selected pair
    const filledOrders = orderBookData
      .filter((order: any) => {
        if (!order.isFilled) return false;
        const isSelectedPair = 
          (order.tokenGet.toLowerCase() === selectedGetToken.toLowerCase() && 
           order.tokenGive.toLowerCase() === selectedGiveToken.toLowerCase()) ||
          (order.tokenGet.toLowerCase() === selectedGiveToken.toLowerCase() && 
           order.tokenGive.toLowerCase() === selectedGetToken.toLowerCase());
        if (isSelectedPair) {
          console.log(`Found filled order #${order.id} for pair`);
        }
        return isSelectedPair;
      })
      .sort((a: any, b: any) => Number(b.id) - Number(a.id)); // Sort by ID descending (most recent)
    
    console.log(`Found ${filledOrders.length} filled orders for this pair`);
    
    if (filledOrders.length === 0) {
      console.log('No filled orders found, returning 0');
      return 0;
    }
    
    // Calculate price from the most recent filled order
    const lastFilled = filledOrders[0];
    const isBuyOrder = lastFilled.tokenGet.toLowerCase() === selectedGetToken.toLowerCase();
    const amountGive = parseFloat(formatUnits(lastFilled.amountGive, 18));
    const amountGet = parseFloat(formatUnits(lastFilled.amountGet, 18));
    const price = isBuyOrder 
      ? amountGive / amountGet
      : amountGet / amountGive;
    
    console.log(`Last filled order #${lastFilled.id}: price=${price}, amountGive=${amountGive}, amountGet=${amountGet}, isBuyOrder=${isBuyOrder}`);
    
    return isNaN(price) ? 0 : price;
  }, [orderBookData, selectedGetToken, selectedGiveToken]);

  // Calculate total trading volume
  const totalVolume = useMemo(() => {
    if (tradeHistoryData.length === 0) return "0 GAS";
    
    const volumeGAS = tradeHistoryData.reduce((sum, trade) => {
      const amount = typeof trade.amountGive === 'string' ? parseFloat(trade.amountGive) : trade.amountGive;
      return sum + (isNaN(amount) ? 0 : amount);
    }, 0);
    
    if (volumeGAS >= 1000000) {
      return `${(volumeGAS / 1000000).toFixed(1)}M GAS`;
    } else if (volumeGAS >= 1000) {
      return `${(volumeGAS / 1000).toFixed(1)}K GAS`;
    } else {
      return `${volumeGAS.toFixed(0)} GAS`;
    }
  }, [tradeHistoryData]);

  // Handle clicking an ask (seller's order) - user will BUY
  const handleClickAsk = (ask: any) => {
    setCustomPrice(ask.price.toString());
    setReceiveAmount(ask.amount.toString());
    setPayAmount((ask.amount * ask.price).toString());
    setActiveOrderTab("buy");
    setTabsValue("buy");
  };

  // Handle clicking a bid (buyer's order) - user will SELL
  const handleClickBid = (bid: any) => {
    setCustomPrice(bid.price.toString());
    setPayAmount(bid.amount.toString());
    setReceiveAmount((bid.amount / bid.price).toString());
    setActiveOrderTab("sell");
    setTabsValue("sell");
  };

  // Auto-fill matching orders after placing a new order
  const autoFillMatches = async (
    receiveAmount: number,
    payAmount: number,
    allOrders: any[]
  ) => {
    if (!address || allOrders.length === 0) {
      console.log('Auto-fill skipped - no address or orders:', !address, allOrders.length);
      return;
    }

    const myPrice = payAmount / receiveAmount;
    let remainingAmount = receiveAmount;
    console.log(`Auto-matching order at price ${myPrice.toFixed(4)}, amount ${remainingAmount}`);

    for (const order of allOrders) {
      if (remainingAmount <= 0.0001) break;

      const orderPrice = order.price;
      const orderAmount = parseFloat(order.amountGet);

      // Try to fill orders at reasonable prices
      if (orderPrice && orderAmount && orderAmount > 0.0001) {
        const fillAmount = Math.min(remainingAmount, orderAmount);
        if (fillAmount > 0.0001) {
          try {
            console.log(`Auto-filling order ${order.id} with ${fillAmount.toFixed(4)} at ${orderPrice.toFixed(4)}`);
            await contractFillOrder(order.id, fillAmount.toString());
            remainingAmount -= fillAmount;
          } catch (error) {
            console.error(`Failed to fill order ${order.id}:`, error);
          }
        }
      }
    }
    console.log(`Auto-fill complete. Remaining: ${remainingAmount.toFixed(4)}`);
  };

  // No auto-connection on mount - user must explicitly click to connect
  // This ensures proper wallet connection flow on both mobile and desktop

  // Ticker animation
  useEffect(() => {
    const interval = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % NEWS_TICKER.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = () => {
    setShowWalletSelector(true);
  };

  const handleSelectWallet = async (walletType: 'metamask' | 'walletconnect') => {
    try {
      await connect(selectedRpc, walletType);
      setShowDisconnect(false);
      toast({
        title: "Connected to NEO X",
        description: `Wallet connected successfully via ${walletType === 'metamask' ? 'MetaMask' : 'WalletConnect'}`,
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    } catch (error: any) {
      let errorMsg = "Failed to connect wallet";
      
      if (error.message?.includes('not installed')) {
        errorMsg = walletType === 'metamask' 
          ? "MetaMask not found. Please install MetaMask extension."
          : "WalletConnect initialization failed. Please try again.";
      } else if (error.message?.includes('No accounts')) {
        errorMsg = "No accounts found. Please create an account in your wallet.";
      } else if (error.code === 4001) {
        errorMsg = "Connection rejected. Please approve the connection in your wallet.";
      } else if (error.message?.includes('QrModal')) {
        errorMsg = "WalletConnect modal failed. Please try MetaMask instead.";
      }
      
      toast({
        title: "Connection Failed",
        description: errorMsg,
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  // Auto-calculate receive amount based on pay input
  const handlePayAmountChange = (value: string) => {
    setPayAmount(value);
    if (value && !isNaN(parseFloat(value))) {
      const price = parseFloat(customPrice) || CURRENT_PRICE;
      if (price > 0) {
        const calculated = (parseFloat(value) / price).toString();
        setReceiveAmount(calculated);
      }
    } else {
      setReceiveAmount("");
    }
  };

  // Auto-calculate pay amount based on receive input
  const handleReceiveAmountChange = (value: string) => {
    setReceiveAmount(value);
    if (value && !isNaN(parseFloat(value))) {
      const price = parseFloat(customPrice) || CURRENT_PRICE;
      const calculated = (parseFloat(value) * price).toString();
      setPayAmount(calculated);
    } else {
      setPayAmount("");
    }
  };

  // Process order book data into asks and bids from real contract orders
  const processedOrderBook = useMemo(() => {
    if (!orderBookData || orderBookData.length === 0) {
      return { asks: [], bids: [] };
    }

    const asks: any[] = [];
    const bids: any[] = [];

    orderBookData.forEach((order: any) => {
      if (!order || !order.tokenGet || !order.amountGet) return;

      // Filter to only orders for the selected token pair
      const isSelectedPair = 
        (order.tokenGet.toLowerCase() === selectedGetToken.toLowerCase() && 
         order.tokenGive.toLowerCase() === selectedGiveToken.toLowerCase()) ||
        (order.tokenGet.toLowerCase() === selectedGiveToken.toLowerCase() && 
         order.tokenGive.toLowerCase() === selectedGetToken.toLowerCase());
      
      if (!isSelectedPair) return;

      // Determine if it's a buy or sell order based on selected tokens
      const isBuyOrder = order.tokenGet.toLowerCase() === selectedGetToken.toLowerCase();
      
      const price = isBuyOrder 
        ? parseFloat(formatUnits(order.amountGive, 18)) / parseFloat(formatUnits(order.amountGet, 18))
        : parseFloat(formatUnits(order.amountGet, 18)) / parseFloat(formatUnits(order.amountGive, 18));

      const amount = parseFloat(formatUnits(order.amountGet, 18));
      const total = isBuyOrder
        ? parseFloat(formatUnits(order.amountGive, 18))
        : parseFloat(formatUnits(order.amountGet, 18)) * price;

      const orderObj = {
        id: order.id,
        price: isNaN(price) ? 0 : price,
        amount: isNaN(amount) ? 0 : amount,
        total: isNaN(total) ? 0 : total,
        expiry: order.expiry ? Number(order.expiry) : 0,
        private: order.allowedTaker && order.allowedTaker.toLowerCase() !== '0x0000000000000000000000000000000000000000',
        isFilled: order.isFilled,
        trader: order.trader,
      };

      if (isBuyOrder) {
        bids.push(orderObj);
      } else {
        asks.push(orderObj);
      }
    });

    // Sort asks ascending, bids descending
    asks.sort((a, b) => a.price - b.price);
    bids.sort((a, b) => b.price - a.price);

    return { asks, bids };
  }, [orderBookData, selectedGetToken, selectedGiveToken]);

  const handleWithdrawGas = async () => {
    if (!withdrawGasAmount || parseFloat(withdrawGasAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Enter a valid GAS amount to withdraw",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    try {
      await withdrawToken(NATIVE_GAS, withdrawGasAmount);
      toast({
        title: "GAS Withdrawn",
        description: `Successfully withdrew ${withdrawGasAmount} GAS`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
      setWithdrawGasAmount("");
      setTimeout(() => refetchBalances(), 2000);
    } catch (error: any) {
      console.error('Withdraw error:', error);
      toast({
        title: "Withdrawal Failed",
        description: error?.message || "Failed to withdraw GAS",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  const handleWithdrawPfork = async () => {
    if (!withdrawPforkAmount || parseFloat(withdrawPforkAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Enter a valid PFORK amount to withdraw",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    try {
      await withdrawToken(PFORK_TOKEN_ADDRESS, withdrawPforkAmount);
      toast({
        title: "PFORK Withdrawn",
        description: `Successfully withdrew ${withdrawPforkAmount} PFORK`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
      setWithdrawPforkAmount("");
      setTimeout(() => refetchBalances(), 2000);
    } catch (error: any) {
      console.error('Withdraw error:', error);
      toast({
        title: "Withdrawal Failed",
        description: error?.message || "Failed to withdraw PFORK",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  const handlePlaceOrder = async () => {
    if (!address) {
      toast({
        title: "Wallet Not Connected",
        description: "Connect your wallet to place orders",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    if (!payAmount || !receiveAmount || parseFloat(payAmount) <= 0 || parseFloat(receiveAmount) <= 0) {
      toast({
        title: "Invalid Order",
        description: "Enter both amounts",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    // Check balance before placing order
    const payNum = parseFloat(payAmount);
    const payingWithPfork = selectedGiveToken.toLowerCase() === PFORK_TOKEN_ADDRESS.toLowerCase();
    const availableBalance = payingWithPfork ? parseFloat(pforkBalance) : parseFloat(gasBalance);
    
    if (payNum > availableBalance) {
      const tokenName = payingWithPfork ? "PFORK" : "GAS";
      toast({
        title: "Insufficient Balance",
        description: `You need ${payNum.toFixed(2)} ${tokenName} but only have ${availableBalance.toFixed(2)}`,
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    try {
      console.log(`Placing ${activeOrderTab} order: ${payAmount} ${getTokenSymbol(selectedGiveToken, availableTokens)} for ${receiveAmount} ${getTokenSymbol(selectedGetToken, availableTokens)}`);
      
      const receiveNum = parseFloat(receiveAmount);
      
      if (orderType === "limit") {
        // Limit order: place maker order
        const expirTime = orderExpiry ? Math.floor(new Date(orderExpiry).getTime() / 1000) : 0;
        
        await contractMakeOrder(
          selectedGetToken,
          receiveNum.toString(),
          selectedGiveToken,
          payNum.toString(),
          expirTime,
          isPrivateOrder ? privateTakerAddress : '0x0000000000000000000000000000000000000000'
        );

        // Wait for order to be confirmed on chain
        await new Promise(r => setTimeout(r, 1500));

      } else {
        // Market order: fill against live order book
        const availableOrders = orderBookData.filter((o: any) => !o.isFilled);
        if (availableOrders.length > 0) {
          console.log(`Market order will fill against ${availableOrders.length} available orders`);
          toast({
            title: "Market Order",
            description: "Market orders will fill against best available prices",
            className: "bg-black border-emerald-900 text-emerald-200 font-mono"
          });
        }
      }

      toast({
        title: "Order Placed",
        description: `${activeOrderTab.toUpperCase()} order submitted!`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });

      // Clear inputs
      setPayAmount("");
      setReceiveAmount("");
      setOrderExpiry("");
      setIsPrivateOrder(false);
      setPrivateTakerAddress("");
      
      // Refetch balances, order book, trades and chart
      setTimeout(() => {
        refetchBalances();
        refetchOrderBook();
        refetchTrades();
        refetchChart();
      }, 2000);
    } catch (error: any) {
      console.error('Order placement error:', error);
      toast({
        title: "Order Failed",
        description: error?.message || "Failed to place order",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  const handleDisconnect = () => {
    disconnect();
    setShowDisconnect(false);
    setPayAmount("");
    setReceiveAmount("");
    toast({
      title: "Wallet Disconnected",
      description: "Exiting the revolution...",
      className: "bg-black border-red-900 text-red-200"
    });
    setTimeout(() => {
      setLocation("/");
    }, 500);
  };

  const handleDepositGas = async () => {
    if (!depositGasAmount || parseFloat(depositGasAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Enter a positive amount",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }
    try {
      await depositToken(depositGasAmount, true);
      toast({
        title: "Deposit Successful",
        description: `Deposited ${depositGasAmount} GAS`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
      setDepositGasAmount("");
      setTimeout(() => {
        refetchBalances();
        refetchOrderBook();
      }, 2000);
    } catch (error: any) {
      toast({
        title: "Deposit Failed",
        description: error.message || "Failed to deposit",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  // Initialize TradingView chart with real trade history
  useEffect(() => {
    if (!chartContainerRef.current || !tradeHistoryData || tradeHistoryData.length === 0) {
      return;
    }

    try {
      // Dispose of old chart if exists
      if (chartInstance) {
        try {
          chartInstance.remove();
        } catch (e) {
          // ignore disposal errors
        }
      }

      // Create chart
      const chart = createChart(chartContainerRef.current, {
        layout: {
          background: { color: '#000000' },
          textColor: '#ef4444',
        },
        width: chartContainerRef.current.clientWidth,
        height: Math.max(300, chartContainerRef.current.clientHeight),
        timeScale: {
          timeVisible: true,
          secondsVisible: true,
        },
      });

      // Add line series for price data
      const lineSeries = (chart as any).addLineSeries({
        color: '#ef4444',
        lineWidth: 2,
      });

      // Format real trade data for chart
      const sortedTrades = [...tradeHistoryData].reverse();
      const chartData = sortedTrades.map((trade: any, idx: number) => ({
        time: Math.floor(Date.now() / 1000) - (sortedTrades.length - idx - 1) * 60,
        value: parseFloat(trade.price) || 0,
      }));

      // Set data and fit content
      if (chartData.length > 0) {
        lineSeries.setData(chartData);
        chart.timeScale().fitContent();
      }

      setChartInstance(chart);

      // Handle resize
      const handleResize = () => {
        if (chartContainerRef.current && chart) {
          try {
            chart.applyOptions({
              width: chartContainerRef.current.clientWidth,
              height: Math.max(300, chartContainerRef.current.clientHeight),
            });
          } catch (e) {
            // ignore resize errors
          }
        }
      };

      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    } catch (error) {
      console.error('Chart initialization error:', error);
    }
  }, [tradeHistoryData]);

  const handleDepositPfork = async () => {
    if (!depositPforkAmount || parseFloat(depositPforkAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Enter a positive amount",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }
    try {
      await depositToken(depositPforkAmount, false);
      toast({
        title: "Deposit Successful",
        description: `Deposited ${depositPforkAmount} PFORK`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
      setDepositPforkAmount("");
      setTimeout(() => {
        refetchBalances();
        refetchOrderBook();
      }, 2000);
    } catch (error: any) {
      toast({
        title: "Deposit Failed",
        description: error.message || "Failed to deposit",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  return (
    <div className="min-h-screen bg-black text-red-50 font-mono flex flex-col crt-grid overflow-hidden relative">
       {/* Scanlines Overlay */}
      <div className="absolute inset-0 pointer-events-none scanlines opacity-30 z-50" />
      
      {/* Header */}
      <header className="flex justify-between items-center p-3 sm:p-4 md:p-6 border-b border-red-900/30 relative z-40 bg-black/80 backdrop-blur overflow-x-auto">
        {/* Left: Logo */}
        <div className="flex items-center space-x-2 sm:space-x-4 group cursor-pointer flex-shrink-0">
          <div className="relative">
            <h1 className="text-xl sm:text-3xl font-heading text-red-600 tracking-tighter group-hover:text-red-500 transition-colors glitch-hover whitespace-nowrap">
              PFORK<span className="text-white">DEX</span>
            </h1>
            <div className="absolute -bottom-1 left-0 w-full h-0.5 bg-red-600 scale-x-0 group-hover:scale-x-100 transition-transform duration-500" />
          </div>
          <span className="hidden md:inline-block px-2 py-1 text-xs bg-red-900/20 text-red-400 border border-red-900 rounded font-bold animate-pulse">
            LIVE
          </span>
        </div>
        
        {/* Middle: RPC Selector with GAS Price */}
        <div className="hidden md:flex flex-col items-center text-xs text-red-400/60 font-mono gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
            <Select value={selectedRpc} onValueChange={(rpc) => { 
              if (isConnected) {
                // Auto-reconnect with new RPC if already connected
                const currentWallet = walletType || 'metamask';
                connect(rpc, currentWallet as any);
              } else {
                // Just update RPC for next connection
                setSelectedRpc(rpc);
              }
            }}>
              <SelectTrigger className="w-48 h-7 bg-black border-red-900/30 text-red-400/80 text-xs focus:ring-0 focus:border-red-600">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-black border-red-900 text-red-400">
                {RPC_ENDPOINTS.map((rpc) => (
                  <SelectItem key={rpc.url} value={rpc.url} className="text-red-400 hover:bg-red-900/30">
                    {rpc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span>GAS: $4.20 <span className="text-green-500">(+2.4%)</span></span>
        </div>
        
        {/* Right: Settings & Wallet */}
        <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" className="text-red-400 hover:text-red-200 hover:bg-red-900/20 hidden md:flex gap-2">
                <Settings className="w-4 h-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="bg-black border-red-900/50 text-red-50 w-full md:w-[600px]">
              <SheetHeader>
                <SheetTitle className="font-heading text-2xl text-red-600 tracking-widest uppercase">Token Management</SheetTitle>
              </SheetHeader>
              <div className="mt-6">
                <TokenManager />
              </div>
            </SheetContent>
          </Sheet>

          <div className="relative">
            <Button 
              onClick={() => isConnected ? setShowDisconnect(!showDisconnect) : handleConnect()}
              variant="outline" 
              className={`border-red-600 text-red-500 hover:bg-red-900/20 hover:text-red-400 min-w-max sm:min-w-[160px] px-3 sm:px-6 py-2 sm:py-2.5 text-sm sm:text-base font-heading tracking-wider transition-all duration-300 ${isConnected ? "bg-red-900/10 border-green-900/50 text-green-500 shadow-[0_0_10px_rgba(34,197,94,0.1)]" : "bg-red-900/5 shadow-[0_0_10px_rgba(220,38,38,0.2)] hover:shadow-[0_0_20px_rgba(220,38,38,0.4)]"}`}
              data-testid="button-wallet-connect"
            >
              {isConnecting ? (
                <span className="animate-pulse text-xs sm:text-sm flex items-center gap-1">
                  <div className="w-1.5 h-1.5 bg-yellow-400 rounded-full animate-pulse" />
                  CONNECTING...
                </span>
              ) : isConnected && address ? (
                <div className="flex items-center gap-1 sm:gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" />
                  <span className="hidden sm:inline font-mono">{address.slice(0, 6)}...{address.slice(-4)}</span>
                  <span className="sm:hidden text-xs font-mono">{address.slice(0, 4)}...</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Wallet className="w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" />
                  <span className="hidden sm:inline font-bold">CONNECT</span>
                  <span className="sm:hidden text-xs font-bold">CONNECT</span>
                </div>
              )}
            </Button>
            {isConnected && showDisconnect && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute top-full right-0 mt-2 bg-black border-2 border-red-600 rounded z-50 w-48"
              >
                <button
                  onClick={handleDisconnect}
                  className="w-full px-4 py-3 text-left text-red-400 hover:bg-red-900/30 hover:text-red-200 font-mono text-sm transition-colors border-t border-red-900 first:border-t-0"
                >
                  ✕ DISCONNECT WALLET
                </button>
              </motion.div>
            )}
          </div>
        </div>

        <WalletSelector
          isOpen={showWalletSelector}
          onClose={() => setShowWalletSelector(false)}
          onSelectWallet={handleSelectWallet}
          isConnecting={isConnecting}
          hasMetaMask={isMetaMaskInstalled()}
        />
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 md:p-6 relative z-10">
        
        {/* Left Column: Order Book */}
        <div className="lg:col-span-3 space-y-1 flex flex-col h-full min-h-[300px] lg:min-h-full">
          <Card className="bg-black/60 border-red-900/30 flex-1 backdrop-blur-sm flex flex-col overflow-hidden">
            <div className="p-3 border-b border-red-900/20 bg-red-950/10 flex justify-between items-center">
               <h3 className="text-red-500 font-bold flex items-center gap-2 text-sm uppercase tracking-wider">
                <TrendingUp className="w-4 h-4" /> Order Book
              </h3>
              <div className="text-[10px] text-red-500/50 font-mono">PFORK/GAS</div>
            </div>
            
            <div className="flex-1 overflow-y-auto scrollbar-hide flex flex-col">
              {/* BIDS Section (Top) */}
              <div className="flex flex-col">
                <div className="sticky top-0 bg-black/80 border-b border-green-900/30 p-2 text-[10px] uppercase font-bold text-emerald-500">
                  BIDS (Buy Orders)
                </div>
                <div className="grid grid-cols-3 text-[10px] uppercase text-red-500/50 p-2 border-b border-red-900/10">
                  <span>Price</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Total</span>
                </div>
                {ordersLoading ? (
                  <div className="text-center text-red-500/50 text-xs py-4">Loading orders...</div>
                ) : processedOrderBook.bids.length === 0 ? (
                  <div className="text-center text-red-500/50 text-xs py-4">No buy orders</div>
                ) : [...processedOrderBook.bids].reverse().map((bid, i) => (
                  <div key={`bid-${bid.id || i}`} onClick={() => handleClickBid(bid)} className={`grid grid-cols-3 text-xs hover:bg-green-900/10 cursor-pointer relative group transition-colors p-1 ${bid.isFilled ? 'opacity-40' : ''}`} title={bid.isFilled ? `Order #${bid.id} - FILLED` : `Order #${bid.id}`}>
                    <div className="absolute right-0 top-0 bottom-0 bg-green-900/5 z-0 transition-all duration-500" style={{ width: `${Math.random() * 60}%` }} />
                    <div className="relative z-10 flex items-center gap-1 pl-1">
                      <span className={`font-mono group-hover:text-emerald-400 ${bid.isFilled ? 'text-emerald-500/40 line-through' : 'text-emerald-500'}`}>{bid.price.toFixed(4)}</span>
                      {bid.private && <Lock className="w-3 h-3 text-emerald-500/70" />}
                      {bid.expiry > 0 && <Clock className="w-3 h-3 text-emerald-500/50" />}
                    </div>
                    <span className={`text-right relative z-10 group-hover:text-red-200 ${bid.isFilled ? 'text-red-200/30 line-through' : 'text-red-200/50'}`}>{bid.amount.toLocaleString()}</span>
                    <span className={`text-right relative z-10 pr-1 ${bid.isFilled ? 'text-red-200/20 line-through' : 'text-red-200/30'}`}>{bid.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {/* Spread (Middle) */}
              <div className="py-3 border-y border-red-900/20 flex flex-col justify-center items-center my-2 bg-red-950/5">
                <div className="text-lg font-bold text-red-500 flex items-center gap-2">
                   {CURRENT_PRICE.toFixed(4)} GAS <ChevronUp className="w-4 h-4 text-green-500" />
                </div>
                <span className="text-xs font-normal text-red-400/50">≈ ${(CURRENT_PRICE * 0.0042).toFixed(4)}</span>
              </div>

              {/* ASKS Section (Bottom) */}
              <div className="flex flex-col">
                <div className="sticky top-0 bg-black/80 border-b border-red-900/30 p-2 text-[10px] uppercase font-bold text-red-500">
                  ASKS (Sell Orders)
                </div>
                <div className="grid grid-cols-3 text-[10px] uppercase text-red-500/50 p-2 border-b border-red-900/10">
                  <span>Price</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Total</span>
                </div>
                {ordersLoading ? (
                  <div className="text-center text-red-500/50 text-xs py-4">Loading orders...</div>
                ) : processedOrderBook.asks.length === 0 ? (
                  <div className="text-center text-red-500/50 text-xs py-4">No sell orders</div>
                ) : [...processedOrderBook.asks].reverse().map((ask, i) => (
                   <div key={`ask-${ask.id || i}`} onClick={() => handleClickAsk(ask)} className={`grid grid-cols-3 text-xs hover:bg-red-900/20 cursor-pointer relative group transition-colors p-1 ${ask.isFilled ? 'opacity-40' : ''}`} title={ask.isFilled ? `Order #${ask.id} - FILLED` : `Order #${ask.id}`}>
                    <div className="absolute right-0 top-0 bottom-0 bg-red-900/10 z-0 transition-all duration-500" style={{ width: `${Math.random() * 60}%` }} />
                    <div className="relative z-10 flex items-center gap-1 pl-1">
                      <span className={`font-mono group-hover:text-red-300 ${ask.isFilled ? 'text-red-400/40 line-through' : 'text-red-400'}`}>{ask.price.toFixed(4)}</span>
                      {ask.private && <Lock className="w-3 h-3 text-red-500/70" />}
                      {ask.expiry > 0 && <Clock className="w-3 h-3 text-red-500/50" />}
                    </div>
                    <span className={`text-right relative z-10 group-hover:text-red-200 ${ask.isFilled ? 'text-red-200/30 line-through' : 'text-red-200/50'}`}>{ask.amount.toLocaleString()}</span>
                    <span className={`text-right relative z-10 pr-1 ${ask.isFilled ? 'text-red-200/20 line-through' : 'text-red-200/30'}`}>{ask.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* Center Column: Chart & Recent Trades */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Chart */}
          <Card className="bg-black/60 border-red-900/30 flex-1 min-h-[250px] sm:min-h-[350px] lg:min-h-[450px] relative overflow-hidden flex flex-col backdrop-blur-sm">
             {/* Chart Header */}
             <div className="p-4 border-b border-red-900/20 flex justify-between items-center bg-red-950/10">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded bg-red-900/20 flex items-center justify-center text-red-500 font-bold text-xs border border-red-900/50">PF</div>
                  <div>
                    <div className="text-sm font-bold text-red-100">PFORK / GAS</div>
                    <div className="text-[10px] text-red-400">Vol: {totalVolume}</div>
                  </div>
                </div>
                <div className="flex gap-1 bg-black/40 p-1 rounded border border-red-900/30">
                   {['1H', '4H', '1D', '1W'].map((tf) => (
                     <button key={tf} className="px-3 py-1 text-xs rounded hover:bg-red-900/40 text-red-500/70 hover:text-red-200 transition-colors focus:bg-red-900/60 focus:text-red-100">
                       {tf}
                     </button>
                   ))}
                </div>
             </div>

             {/* TradingView Chart */}
             <div ref={chartContainerRef} className="flex-1 w-full h-full" style={{ minHeight: 'clamp(200px, 40vh, 400px)' }} />
             
             {/* Fallback message when no trades */}
             {tradeHistoryData.length === 0 && (
               <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded text-red-500/60 text-sm">
                 No trade history yet - chart will populate with real trades
               </div>
             )}
          </Card>

          {/* Recent Trades / Your Orders */}
          <Card className="bg-black/60 border-red-900/30 h-56 flex flex-col backdrop-blur-sm">
             <div className="p-3 border-b border-red-900/20 bg-red-950/10 flex justify-between items-center overflow-x-auto">
               <div className="flex gap-1 whitespace-nowrap">
                 <button
                   onClick={() => setRightPanelView('trades')}
                   className={`flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider font-bold px-2 sm:px-3 py-1 rounded transition-all ${
                     rightPanelView === 'trades'
                       ? 'bg-red-900/30 text-red-500 border border-red-900/50'
                       : 'text-red-500/50 hover:text-red-500'
                   }`}
                   data-testid="button-view-trades"
                 >
                   <History className="w-3 h-3 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Market Trades</span><span className="sm:hidden">Trades</span>
                 </button>
                 <button
                   onClick={() => setRightPanelView('orders')}
                   className={`flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider font-bold px-2 sm:px-3 py-1 rounded transition-all ${
                     rightPanelView === 'orders'
                       ? 'bg-red-900/30 text-red-500 border border-red-900/50'
                       : 'text-red-500/50 hover:text-red-500'
                   }`}
                   data-testid="button-view-orders"
                 >
                   <BookOpen className="w-3 h-3 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Your Orders</span><span className="sm:hidden">Orders</span>
                 </button>
                 <button
                   onClick={() => setRightPanelView('deposits')}
                   className={`flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider font-bold px-2 sm:px-3 py-1 rounded transition-all ${
                     rightPanelView === 'deposits'
                       ? 'bg-yellow-900/30 text-yellow-500 border border-yellow-900/50'
                       : 'text-red-500/50 hover:text-red-500'
                   }`}
                   data-testid="button-view-deposits"
                 >
                   <ArrowDownLeft className="w-3 h-3 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Deposits</span><span className="sm:hidden">Dep</span>
                 </button>
                 <button
                   onClick={() => setRightPanelView('withdrawals')}
                   className={`flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider font-bold px-2 sm:px-3 py-1 rounded transition-all ${
                     rightPanelView === 'withdrawals'
                       ? 'bg-orange-900/30 text-orange-500 border border-orange-900/50'
                       : 'text-red-500/50 hover:text-red-500'
                   }`}
                   data-testid="button-view-withdrawals"
                 >
                   <ArrowUpRight className="w-3 h-3 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Withdrawals</span><span className="sm:hidden">Wth</span>
                 </button>
               </div>
            </div>

            {rightPanelView === 'trades' ? (
              <>
                <div className="grid grid-cols-4 text-[10px] uppercase text-red-500/50 p-2 border-b border-red-900/10">
                  <span>Price</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Time</span>
                  <span className="text-right">Side</span>
                </div>
                
                <div className="overflow-y-auto flex-1 p-2 space-y-0.5 scrollbar-hide">
                  {tradesLoading ? (
                    <div className="text-center text-red-500/50 text-xs py-4">Loading trades...</div>
                  ) : tradeHistoryData.length === 0 ? (
                    <div className="text-center text-red-500/50 text-xs py-4">No recent trades</div>
                  ) : (
                    tradeHistoryData.map((trade, i) => (
                      <div key={trade.id || i} className="grid grid-cols-4 text-xs hover:bg-red-900/10 p-1 border-b border-red-900/5 last:border-0">
                        <span className={`font-mono ${trade.type === 'buy' ? "text-emerald-500" : "text-red-400"}`}>{trade.price.toFixed(4)}</span>
                        <span className="text-right text-red-200/70 font-mono">{trade.amount.toLocaleString()}</span>
                        <span className="text-right text-red-200/40">{trade.time}</span>
                        <span className={`text-right uppercase text-[10px] font-bold ${trade.type === 'buy' ? "text-emerald-500" : "text-red-400"}`}>{trade.type}</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : rightPanelView === 'orders' ? (
              <>
                <div className="grid grid-cols-6 text-[10px] uppercase text-red-500/50 p-2 border-b border-red-900/10">
                  <span>#ID</span>
                  <span>Type</span>
                  <span className="text-right">Price</span>
                  <span className="text-right">Amount</span>
                  <span className="text-center">Status</span>
                  <span className="text-right">Action</span>
                </div>
                
                <div className="overflow-y-auto flex-1 p-2 space-y-0.5 scrollbar-hide">
                  {ordersLoading ? (
                    <div className="text-center text-red-500/50 text-xs py-4">Loading orders...</div>
                  ) : userOrders.length === 0 ? (
                    <div className="text-center text-red-500/50 text-xs py-4">No orders</div>
                  ) : (
                    userOrders.map((order, i) => {
                      const orderFromData = orderBookData?.find((o: any) => o.id === order.id);
                      return (
                        <div key={order.id || i} className={`grid grid-cols-6 text-xs hover:bg-red-900/10 p-1 border-b border-red-900/5 last:border-0 items-center group ${order.isFilled ? 'opacity-60' : ''}`} title={`Order #${order.id} - ${order.type.toUpperCase()} - ${order.isFilled ? 'FILLED' : 'OPEN'}`}>
                          <a 
                            href={`${EXPLORER_URL}/address/${DEX_CONTRACT_ADDRESS}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`font-mono hover:text-red-300 cursor-pointer ${order.isFilled ? 'text-red-200/40 line-through' : 'text-red-200/70'}`}
                            data-testid={`link-order-${order.id}`}
                          >
                            #{order.id}
                          </a>
                          <span className={`uppercase text-[10px] font-bold ${order.type === 'buy' ? "text-emerald-500" : "text-red-400"} ${order.isFilled ? 'opacity-50' : ''}`}>{order.type}</span>
                          <span className={`text-right font-mono ${order.isFilled ? 'text-red-200/40 line-through' : 'text-red-200/70'}`}>{order.price.toFixed(4)}</span>
                          <span className={`text-right font-mono ${order.isFilled ? 'text-red-200/40 line-through' : 'text-red-200/70'}`} title={`Amount: ${order.amount}`}>{order.amount.toFixed(order.amount < 1 ? 6 : 2)}</span>
                          <div className="text-center" data-testid={`text-status-${order.id}`}>
                            {order.isFilled ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-900/30 text-blue-400 border border-blue-700/30">FILLED</span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-900/30 text-emerald-400 border border-emerald-700/30">OPEN</span>
                            )}
                          </div>
                          <button
                            onClick={() => handleCancelOrder(order.id)}
                            disabled={cancelOrderLoading || order.isFilled}
                            className="text-right text-red-500 hover:text-red-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            data-testid={`button-cancel-order-${order.id}`}
                            title={order.isFilled ? "Cannot cancel filled order" : "Cancel order"}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : rightPanelView === 'deposits' ? (
              <>
                <div className="grid grid-cols-4 text-[10px] uppercase text-yellow-500/50 p-2 border-b border-yellow-900/10">
                  <span>Token</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Time</span>
                  <span className="text-right">Hash</span>
                </div>
                
                <div className="overflow-y-auto flex-1 p-2 space-y-0.5 scrollbar-hide">
                  {depositsLoading ? (
                    <div className="text-center text-yellow-500/50 text-xs py-4">Loading deposits...</div>
                  ) : depositHistory.length === 0 ? (
                    <div className="text-center text-yellow-500/50 text-xs py-4">No deposits yet</div>
                  ) : (
                    depositHistory.map((deposit, i) => (
                      <div key={deposit.id || i} className="grid grid-cols-4 text-xs hover:bg-yellow-900/10 p-1 border-b border-yellow-900/5 last:border-0">
                        <span className="text-yellow-400 font-mono uppercase">{deposit.type}</span>
                        <span className="text-right text-yellow-200/70 font-mono">{deposit.amount.toFixed(4)}</span>
                        <span className="text-right text-yellow-200/40 text-[9px]">{deposit.time}</span>
                        <a 
                          href={`${EXPLORER_URL}/tx/${deposit.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-right text-yellow-500 hover:text-yellow-300 text-[9px] font-mono truncate"
                          data-testid="link-deposit-tx"
                        >
                          {deposit.txHash?.slice(0, 8)}...
                        </a>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-4 text-[10px] uppercase text-orange-500/50 p-2 border-b border-orange-900/10">
                  <span>Token</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">Time</span>
                  <span className="text-right">Hash</span>
                </div>
                
                <div className="overflow-y-auto flex-1 p-2 space-y-0.5 scrollbar-hide">
                  {withdrawalsLoading ? (
                    <div className="text-center text-orange-500/50 text-xs py-4">Loading withdrawals...</div>
                  ) : withdrawalHistory.length === 0 ? (
                    <div className="text-center text-orange-500/50 text-xs py-4">No withdrawals yet</div>
                  ) : (
                    withdrawalHistory.map((withdrawal, i) => (
                      <div key={withdrawal.id || i} className="grid grid-cols-4 text-xs hover:bg-orange-900/10 p-1 border-b border-orange-900/5 last:border-0">
                        <span className="text-orange-400 font-mono uppercase">{withdrawal.type}</span>
                        <span className="text-right text-orange-200/70 font-mono">{withdrawal.amount.toFixed(4)}</span>
                        <span className="text-right text-orange-200/40 text-[9px]">{withdrawal.time}</span>
                        <a 
                          href={`${EXPLORER_URL}/tx/${withdrawal.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-right text-orange-500 hover:text-orange-300 text-[9px] font-mono truncate"
                          data-testid="link-withdrawal-tx"
                        >
                          {withdrawal.txHash?.slice(0, 8)}...
                        </a>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </Card>
        </div>

        {/* Right Column: Trade Form */}
        <div className="lg:col-span-3 flex flex-col h-full">
          <Card className="bg-black/80 border-red-600/50 p-0 h-full shadow-[0_0_30px_rgba(220,38,38,0.1)] backdrop-blur-md relative overflow-hidden flex flex-col">
            {/* Decor */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-600 to-transparent z-20" />
            
            <Tabs value={tabsValue} onValueChange={(val) => {
              setTabsValue(val);
              if (val === 'buy' || val === 'sell') setActiveOrderTab(val);
            }} className="w-full flex-1 flex flex-col">
              <TabsList className="grid w-full grid-cols-4 bg-red-950/30 p-1 h-12 sm:h-14 rounded-none border-b border-red-900/30">
                <TabsTrigger value="deposit" className="h-full data-[state=active]:bg-yellow-900/20 data-[state=active]:text-yellow-400 data-[state=active]:border-b-2 data-[state=active]:border-yellow-500 text-red-500/50 font-heading tracking-widest sm:tracking-normal rounded-none transition-all text-[0.6rem] sm:text-xs px-1 sm:px-3">DEP</TabsTrigger>
                <TabsTrigger value="withdraw" className="h-full data-[state=active]:bg-orange-900/20 data-[state=active]:text-orange-400 data-[state=active]:border-b-2 data-[state=active]:border-orange-500 text-red-500/50 font-heading tracking-widest sm:tracking-normal rounded-none transition-all text-[0.6rem] sm:text-xs px-1 sm:px-3">WITH</TabsTrigger>
                <TabsTrigger value="buy" className="h-full data-[state=active]:bg-emerald-900/20 data-[state=active]:text-emerald-400 data-[state=active]:border-b-2 data-[state=active]:border-emerald-500 text-red-500/50 font-heading tracking-widest sm:tracking-normal rounded-none transition-all text-[0.6rem] sm:text-xs px-1 sm:px-3">BUY</TabsTrigger>
                <TabsTrigger value="sell" className="h-full data-[state=active]:bg-red-900/20 data-[state=active]:text-red-100 data-[state=active]:border-b-2 data-[state=active]:border-red-500 text-red-500/50 font-heading tracking-widest sm:tracking-normal rounded-none transition-all text-[0.6rem] sm:text-xs px-1 sm:px-3">SELL</TabsTrigger>
              </TabsList>

              {/* Deposit Tab */}
              <TabsContent value="deposit" className="p-4 sm:p-6 space-y-4 sm:space-y-6 flex-1 overflow-y-auto">
                <div className="space-y-4">
                  <div className="bg-yellow-900/10 border border-yellow-900/30 rounded p-3 text-xs text-yellow-300">
                    Deposit GAS or PFORK tokens to start trading on the DEX
                  </div>

                  {/* Deposit GAS */}
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold flex items-center gap-2">
                      <Droplet className="w-3 h-3" /> Deposit GAS
                    </label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-lg font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12"
                        value={depositGasAmount}
                        onChange={(e) => setDepositGasAmount(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">GAS</span>
                    </div>
                    <Button 
                      onClick={handleDepositGas}
                      disabled={depositLoading || !depositGasAmount}
                      className="w-full bg-yellow-900/30 hover:bg-yellow-900/50 text-yellow-400 border border-yellow-900/50 font-mono text-sm"
                    >
                      {depositLoading ? "Processing..." : "Deposit GAS"}
                    </Button>
                  </div>

                  {/* Divider */}
                  <div className="py-2 border-t border-red-900/20" />

                  {/* Deposit PFORK */}
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold flex items-center gap-2">
                      <Zap className="w-3 h-3" /> Deposit PFORK
                    </label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-lg font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12"
                        value={depositPforkAmount}
                        onChange={(e) => setDepositPforkAmount(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">PFORK</span>
                    </div>
                    <Button 
                      onClick={handleDepositPfork}
                      disabled={depositLoading || !depositPforkAmount}
                      className="w-full bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 font-mono text-sm"
                    >
                      {depositLoading ? "Processing..." : "Deposit PFORK"}
                    </Button>
                  </div>

                  {/* Info */}
                  <div className="pt-4 text-[10px] text-red-500/60 space-y-1">
                    <div>Current GAS Balance: <span className="text-green-400">{parseFloat(gasBalance).toFixed(4)}</span></div>
                    <div>Current PFORK Balance: <span className="text-green-400">{parseFloat(pforkBalance).toFixed(4)}</span></div>
                  </div>
                </div>
              </TabsContent>

              {/* Withdraw Tab */}
              <TabsContent value="withdraw" className="p-4 sm:p-6 space-y-4 sm:space-y-6 flex-1 overflow-y-auto">
                <div className="space-y-4">
                  <div className="bg-orange-900/10 border border-orange-900/30 rounded p-3 text-xs text-orange-300">
                    Withdraw your deposited GAS or PFORK tokens from the DEX
                  </div>

                  {/* Withdraw GAS */}
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold flex items-center gap-2">
                      <Droplet className="w-3 h-3" /> Withdraw GAS
                    </label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-lg font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12"
                        value={withdrawGasAmount}
                        onChange={(e) => setWithdrawGasAmount(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">GAS</span>
                    </div>
                    <Button 
                      onClick={handleWithdrawGas}
                      disabled={withdrawLoading || !withdrawGasAmount}
                      className="w-full bg-orange-900/30 hover:bg-orange-900/50 text-orange-400 border border-orange-900/50 font-mono text-sm"
                      data-testid="button-withdraw-gas"
                    >
                      {withdrawLoading ? "Processing..." : "Withdraw GAS"}
                    </Button>
                  </div>

                  {/* Divider */}
                  <div className="py-2 border-t border-red-900/20" />

                  {/* Withdraw PFORK */}
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold flex items-center gap-2">
                      <Zap className="w-3 h-3" /> Withdraw PFORK
                    </label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-lg font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12"
                        value={withdrawPforkAmount}
                        onChange={(e) => setWithdrawPforkAmount(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">PFORK</span>
                    </div>
                    <Button 
                      onClick={handleWithdrawPfork}
                      disabled={withdrawLoading || !withdrawPforkAmount}
                      className="w-full bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 font-mono text-sm"
                      data-testid="button-withdraw-pfork"
                    >
                      {withdrawLoading ? "Processing..." : "Withdraw PFORK"}
                    </Button>
                  </div>

                  {/* Info */}
                  <div className="pt-4 text-[10px] text-red-500/60 space-y-1">
                    <div>DEX Balance - GAS: <span className="text-green-400">{parseFloat(gasBalance).toFixed(4)}</span></div>
                    <div>DEX Balance - PFORK: <span className="text-green-400">{parseFloat(pforkBalance).toFixed(4)}</span></div>
                  </div>
                </div>
              </TabsContent>
              
              {/* Buy/Sell Tab Contents */}
              <TabsContent value="buy" className="p-4 sm:p-6 space-y-4 sm:space-y-6 flex-1 overflow-y-auto">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold">Trading Pair</label>
                    <Select value={selectedPair} onValueChange={setSelectedPair}>
                      <SelectTrigger className="bg-black/50 border-red-900/50 text-red-400 text-xs h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-black border-red-900 text-red-400 max-h-56">
                        {generatePairs(availableTokens).map((pair) => {
                          const [t1, t2] = getPairTokens(pair);
                          const sym1 = getTokenSymbol(t1, availableTokens, "???");
                          const sym2 = getTokenSymbol(t2, availableTokens, "???");
                          return (
                            <SelectItem key={pair} value={pair} className="text-red-400">
                              {sym1} / {sym2}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold">Price ({getTokenSymbol(selectedGiveToken, availableTokens, "???")} per {getTokenSymbol(selectedGetToken, availableTokens, "???")})</label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.0040"
                        step="0.0001"
                        className="bg-black/50 border-red-900/50 text-right pr-12 text-sm font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-10"
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                        data-testid="input-price"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-xs font-bold">{getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                    </div>
                  </div>

                  <div className="flex justify-between items-center bg-red-900/10 p-2 rounded border border-red-900/20">
                   <span className="text-xs text-red-400/70 uppercase tracking-wider">Order Type</span>
                   <div className="flex gap-2">
                      <button
                        onClick={() => setOrderType("limit")}
                        className={`px-3 py-1 text-xs font-bold rounded transition-all ${
                          orderType === "limit"
                            ? "bg-red-600 text-white border border-red-500 shadow-[0_0_10px_rgba(220,38,38,0.5)]"
                            : "text-red-400 hover:bg-red-900/30 border border-transparent"
                        }`}
                        data-testid="button-order-type-limit"
                      >
                        LIMIT
                      </button>
                      <button
                        onClick={() => setOrderType("market")}
                        className={`px-3 py-1 text-xs font-bold rounded transition-all ${
                          orderType === "market"
                            ? "bg-red-600 text-white border border-red-500 shadow-[0_0_10px_rgba(220,38,38,0.5)]"
                            : "text-red-400 hover:bg-red-900/30 border border-transparent"
                        }`}
                        data-testid="button-order-type-market"
                      >
                        MARKET
                      </button>
                   </div>
                </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2 group">
                    <div className="flex justify-between text-[10px] text-red-400/70 uppercase font-bold">
                      <span>Pay with</span>
                      <span>Bal: {parseFloat(selectedGiveTokenBalance).toFixed(2)} {getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                    </div>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-xl font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12 transition-all group-hover:border-red-700"
                        value={payAmount}
                        onChange={(e) => handlePayAmountChange(e.target.value)}
                        data-testid="input-pay-amount"
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                         <div className="w-px h-4 bg-red-900/50"></div>
                         <span className="text-red-500 text-sm font-bold">{getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-center relative py-2">
                    <div className="absolute inset-0 flex items-center">
                       <div className="w-full border-t border-red-900/20"></div>
                    </div>
                    <button onClick={handleFlipDirection} className="relative bg-black p-2 rounded-full border border-red-900/30 text-red-500 cursor-pointer hover:bg-red-900/20 hover:scale-110 transition-all flex flex-col items-center justify-center" data-testid="button-flip-direction">
                       <ArrowRightLeft className={`w-4 h-4 transition-transform ${isReversed ? '' : 'rotate-90'}`} />
                       <span className="text-[8px] text-red-500/60 mt-0.5">@ {CURRENT_PRICE.toFixed(4)}</span>
                    </button>
                  </div>

                  <div className="space-y-2 group">
                    <div className="flex justify-between text-[10px] text-red-400/70 uppercase font-bold">
                      <span>Receive</span>
                      <span>Bal: {parseFloat(selectedGetTokenBalance).toFixed(2)} {getTokenSymbol(selectedGetToken, availableTokens)}</span>
                    </div>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-xl font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12 transition-all group-hover:border-red-700"
                        value={receiveAmount}
                        onChange={(e) => handleReceiveAmountChange(e.target.value)}
                        data-testid="input-receive-amount"
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                         <div className="w-px h-4 bg-red-900/50"></div>
                         <span className="text-red-500 text-sm font-bold">{getTokenSymbol(selectedGetToken, availableTokens)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Advanced Order Options */}
                  <div className="pt-4 border-t border-red-900/20 space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-red-400 uppercase font-bold flex items-center gap-2">
                        <Clock className="w-3 h-3" /> Expiry (Optional)
                      </Label>
                      <Input 
                        type="datetime-local"
                        className="w-40 bg-black/30 border-red-900/30 text-xs h-7 font-mono text-red-300"
                        value={orderExpiry}
                        onChange={(e) => setOrderExpiry(e.target.value)}
                      />
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-red-400 uppercase font-bold flex items-center gap-2">
                        <Lock className="w-3 h-3" /> Private Order (RFQ)
                      </Label>
                      <Switch 
                        checked={isPrivateOrder}
                        onCheckedChange={setIsPrivateOrder}
                        className="data-[state=checked]:bg-red-600"
                      />
                    </div>

                    {isPrivateOrder && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="space-y-1"
                      >
                         <Input 
                          placeholder="Allowed Taker Address (0x...)"
                          className="bg-black/30 border-red-900/30 text-xs h-8 font-mono text-red-300 placeholder:text-red-900/50"
                          value={privateTakerAddress}
                          onChange={(e) => setPrivateTakerAddress(e.target.value)}
                        />
                      </motion.div>
                    )}

                    {!isPrivateOrder && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="flex items-start gap-2 p-3 bg-yellow-950/20 border border-yellow-900/30 rounded-md"
                      >
                        <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-[10px] text-yellow-500/90 font-bold uppercase">Front-Running Risk</p>
                          <p className="text-[10px] text-yellow-500/70 leading-relaxed">
                            Public orders can be front-run by MEV bots. Enable "Private Order" to restrict who can fill your order, or use an anti-MEV RPC endpoint for better protection.
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>

                <div className="pt-6 space-y-3">
                  {payAmount && receiveAmount && (
                    <div className="p-3 bg-red-950/30 border border-red-900/50 rounded space-y-2">
                      <p className="text-[10px] uppercase text-red-500 font-bold">Order Summary</p>
                      <div className="text-xs text-red-200/70 space-y-1 font-mono">
                        <div className="flex justify-between">
                          <span>You will {activeOrderTab === 'sell' ? 'SELL' : 'BUY'}:</span>
                          <span className="text-red-300 font-bold">{parseFloat(payAmount).toFixed(4)} {getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>You will {activeOrderTab === 'sell' ? 'RECEIVE' : 'PAY'}:</span>
                          <span className="text-emerald-400 font-bold">{parseFloat(receiveAmount).toFixed(4)} {getTokenSymbol(selectedGetToken, availableTokens)}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-red-900/30">
                          <span>Price:</span>
                          <span className="text-red-300">{(parseFloat(receiveAmount) / parseFloat(payAmount)).toFixed(6)}</span>
                        </div>
                      </div>
                      <a 
                        href={`${EXPLORER_URL}/address/${DEX_CONTRACT_ADDRESS}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[9px] text-red-500 hover:text-red-300 transition-colors inline-block mt-2"
                        data-testid="link-dex-contract"
                      >
                        View DEX Contract on Explorer →
                      </a>
                    </div>
                  )}

                  <div className="flex justify-between text-[10px] text-red-500/60 font-mono">
                     <span>Trading Fee</span>
                     <span className="text-red-400">0.1% <span className="text-emerald-500">(0.05% w/ PFORK)</span></span>
                  </div>

                  <Button 
                    onClick={handlePlaceOrder}
                    disabled={makeOrderLoading || !payAmount || !receiveAmount}
                    className="w-full bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white font-heading text-xl tracking-[0.2em] py-8 shadow-[0_0_20px_rgba(220,38,38,0.4)] hover:shadow-[0_0_30px_rgba(220,38,38,0.6)] transition-all border border-red-500/20 group relative overflow-hidden disabled:opacity-50 disabled:cursor-not-allowed"
                    data-testid="button-engage-order"
                  >
                    <span className="relative z-10">{makeOrderLoading ? "PROCESSING..." : "ENGAGE ORDER"}</span>
                    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-overlay" />
                    <div className="absolute top-0 -left-full w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent transform -skew-x-12 group-hover:animate-shimmer" />
                  </Button>
                </div>

                <div className="pt-2 text-[10px] text-center text-red-500/40 flex items-center justify-center gap-2 bg-red-950/10 p-2 rounded border border-red-900/10">
                  <ShieldAlert className="w-3 h-3" />
                  <span>Protected by Anti-MEV Technology v2.0</span>
                </div>
              </TabsContent>

              <TabsContent value="sell" className="p-6 space-y-6 flex-1">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold">Trading Pair</label>
                    <div className="bg-black/50 border border-red-900/50 text-red-400 text-xs h-10 rounded flex items-center px-3 font-mono">
                      {getTokenSymbol(selectedGiveToken, availableTokens)} / {getTokenSymbol(selectedGetToken, availableTokens)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs text-red-400/70 uppercase font-bold">Price ({getTokenSymbol(selectedGiveToken, availableTokens, "???")} per {getTokenSymbol(selectedGetToken, availableTokens, "???")})</label>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.0040"
                        step="0.0001"
                        className="bg-black/50 border-red-900/50 text-right pr-12 text-sm font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-10"
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-xs font-bold">{getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 group">
                    <div className="flex justify-between text-[10px] text-red-400/70 uppercase font-bold">
                      <span>Sell Amount</span>
                      <span>Bal: {parseFloat(selectedGiveTokenBalance).toFixed(2)} {getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                    </div>
                    <div className="relative">
                      <Input 
                        type="number" 
                        placeholder="0.00"
                        className="bg-black/50 border-red-900/50 text-right pr-16 text-xl font-mono focus-visible:ring-red-500 focus-visible:border-red-500 h-12 transition-all group-hover:border-red-700"
                        value={payAmount}
                        onChange={(e) => handlePayAmountChange(e.target.value)}
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                         <div className="w-px h-4 bg-red-900/50"></div>
                         <span className="text-red-500 text-sm font-bold">{getTokenSymbol(selectedGiveToken, availableTokens)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-center relative py-2">
                    <div className="absolute inset-0 flex items-center">
                       <div className="w-full border-t border-red-900/20"></div>
                    </div>
                    <div className="relative bg-black p-2 rounded-full border border-red-900/30 text-red-500 text-[10px] text-red-500/60">
                       ≈ {receiveAmount ? parseFloat(receiveAmount).toFixed(4) : "0.00"} {getTokenSymbol(selectedGetToken, availableTokens)}
                    </div>
                  </div>

                  <Button 
                    onClick={handlePlaceOrder}
                    disabled={makeOrderLoading || !payAmount || !receiveAmount}
                    className="w-full bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white font-heading text-xl tracking-[0.2em] py-8 shadow-[0_0_20px_rgba(220,38,38,0.4)] hover:shadow-[0_0_30px_rgba(220,38,38,0.6)] transition-all border border-red-500/20 group relative overflow-hidden disabled:opacity-50 disabled:cursor-not-allowed"
                    data-testid="button-place-sell"
                  >
                    <span className="relative z-10">{makeOrderLoading ? "PROCESSING..." : "PLACE SELL"}</span>
                    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-overlay" />
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </Card>
        </div>
      </main>

      {/* Contract Info Footer */}
      <div className="bg-black border-t border-red-900/30 px-4 py-3 flex justify-between items-center text-xs font-mono gap-4">
        <div className="flex items-center gap-2 text-red-400/70">
          <ShieldAlert className="w-4 h-4" />
          <span>Contract Transparency</span>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              // Download ABI
              fetch('/api/contract-abi')
                .then(res => res.json())
                .then(abi => {
                  const element = document.createElement('a');
                  element.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(abi, null, 2)));
                  element.setAttribute('download', 'PforkDex-ABI.json');
                  element.style.display = 'none';
                  document.body.appendChild(element);
                  element.click();
                  document.body.removeChild(element);
                  toast({
                    title: "ABI Downloaded",
                    description: "PforkDex-ABI.json has been downloaded",
                    className: "bg-black border-emerald-900 text-emerald-200 font-mono"
                  });
                })
                .catch(err => {
                  console.error('Failed to download ABI:', err);
                  toast({
                    title: "Download Failed",
                    description: "Could not download ABI file",
                    variant: "destructive",
                    className: "bg-black border-red-900 text-red-500 font-mono"
                  });
                });
            }}
            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-900/70 border border-red-900 text-red-400 hover:text-red-300 text-xs rounded"
            data-testid="button-download-abi"
          >
            ↓ ABI
          </Button>
          <a
            href={`${EXPLORER_URL}/address/${DEX_CONTRACT_ADDRESS}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-900/70 border border-red-900 text-red-400 hover:text-red-300 text-xs rounded inline-block"
            data-testid="link-explorer"
          >
            🔍 Explorer
          </a>
          <Button
            onClick={() => {
              // Download Solidity source
              fetch('/api/contract-source')
                .then(res => res.text())
                .then(source => {
                  const element = document.createElement('a');
                  element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(source));
                  element.setAttribute('download', 'PforkDex.sol');
                  element.style.display = 'none';
                  document.body.appendChild(element);
                  element.click();
                  document.body.removeChild(element);
                  toast({
                    title: "Source Downloaded",
                    description: "PforkDex.sol has been downloaded",
                    className: "bg-black border-emerald-900 text-emerald-200 font-mono"
                  });
                })
                .catch(err => {
                  console.error('Failed to download source:', err);
                  toast({
                    title: "Download Failed",
                    description: "Could not download source file",
                    variant: "destructive",
                    className: "bg-black border-red-900 text-red-500 font-mono"
                  });
                });
            }}
            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-900/70 border border-red-900 text-red-400 hover:text-red-300 text-xs rounded"
            data-testid="button-download-source"
          >
            ↓ Source
          </Button>
        </div>
      </div>

      {/* News Ticker Footer */}
      <div className="h-8 bg-red-950/30 border-t border-red-900/30 relative overflow-hidden flex items-center">
         <div className="absolute left-0 bg-red-900/80 px-3 py-1 text-[10px] font-bold text-white z-20 uppercase tracking-widest flex items-center gap-2">
            <Radio className="w-3 h-3 animate-pulse" /> Live Network
         </div>
         <div className="flex whitespace-nowrap animate-marquee pl-32">
            {NEWS_TICKER.map((item, i) => (
              <div key={i} className="flex items-center mx-8 text-xs text-red-400/80 font-mono">
                <Zap className="w-3 h-3 mr-2 text-yellow-500" />
                {item}
              </div>
            ))}
             {/* Duplicate for smooth loop */}
             {NEWS_TICKER.map((item, i) => (
              <div key={`dup-${i}`} className="flex items-center mx-8 text-xs text-red-400/80 font-mono">
                <Zap className="w-3 h-3 mr-2 text-yellow-500" />
                {item}
              </div>
            ))}
         </div>
      </div>

      <style>{`
        .scrollbar-hide::-webkit-scrollbar {
            display: none;
        }
        .scrollbar-hide {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
        @keyframes shimmer {
          100% {
            left: 200%;
          }
        }
        .animate-shimmer {
          animation: shimmer 2s infinite linear;
        }
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          animation: marquee 20s linear infinite;
        }
      `}</style>
    </div>
  );
}
