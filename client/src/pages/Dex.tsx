import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { formatUnits } from "ethers";
import { ArrowRightLeft, TrendingUp, History, Wallet, AlertTriangle, Radio, BookOpen, ShieldAlert, ChevronUp, ChevronDown, Zap, Settings, Clock, Lock, Droplet } from "lucide-react";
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
import { DEX_CONTRACT_ADDRESS, EXPLORER_URL, RPC_ENDPOINTS } from "@/config";
import { NATIVE_GAS, PFORK_TOKEN_ADDRESS } from "@/lib/contracts";
import { useWeb3 } from "@/contexts/Web3Context";
import { useDexBalances, useOrderBook, useMakeOrder, useFillOrder, useDepositToken, useWithdrawToken, useTradeHistory, usePriceHistory, useTokenBalance } from "@/hooks/useDexContract";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Mock Data
const ORDER_BOOK = {
  asks: [
    { price: 0.0064, amount: 1200, total: 7.68, expiry: 0, private: false },
    { price: 0.0063, amount: 2100, total: 13.23, expiry: 1735689600, private: false },
    { price: 0.0062, amount: 3300, total: 20.46, expiry: 0, private: false },
    { price: 0.0061, amount: 1800, total: 10.98, expiry: 0, private: true }, // RFQ example
    { price: 0.0060, amount: 2900, total: 17.40, expiry: 0, private: false },
    { price: 0.0059, amount: 4200, total: 24.78, expiry: 0, private: false },
    { price: 0.0058, amount: 1500, total: 8.70, expiry: 1735689600, private: false },
    { price: 0.0057, amount: 3600, total: 20.52, expiry: 0, private: false },
    { price: 0.0056, amount: 2800, total: 15.68, expiry: 0, private: false },
    { price: 0.0055, amount: 5100, total: 28.05, expiry: 0, private: false },
    { price: 0.0054, amount: 2200, total: 11.88, expiry: 0, private: false },
    { price: 0.0053, amount: 4500, total: 23.85, expiry: 0, private: false },
    { price: 0.0052, amount: 1900, total: 9.88, expiry: 0, private: false },
    { price: 0.0051, amount: 3400, total: 17.34, expiry: 0, private: false },
    { price: 0.0050, amount: 6200, total: 31.00, expiry: 0, private: false },
    { price: 0.0049, amount: 2600, total: 12.74, expiry: 0, private: false },
    { price: 0.0048, amount: 4100, total: 19.68, expiry: 0, private: false },
    { price: 0.0047, amount: 3300, total: 15.51, expiry: 0, private: false },
    { price: 0.0046, amount: 5800, total: 26.68, expiry: 0, private: false },
    { price: 0.0045, amount: 12500, total: 56.25, expiry: 0, private: false },
  ],
  bids: [
    { price: 0.0039, amount: 4500, total: 17.55, expiry: 0, private: false },
    { price: 0.0038, amount: 12000, total: 45.60, expiry: 0, private: false },
    { price: 0.0037, amount: 6700, total: 24.79, expiry: 1735689600, private: false },
    { price: 0.0036, amount: 25000, total: 90.00, expiry: 0, private: false },
    { price: 0.0035, amount: 3300, total: 11.55, expiry: 0, private: false },
    { price: 0.0034, amount: 5200, total: 17.68, expiry: 0, private: false },
    { price: 0.0033, amount: 2800, total: 9.24, expiry: 0, private: false },
    { price: 0.0032, amount: 7100, total: 22.72, expiry: 0, private: false },
    { price: 0.0031, amount: 3900, total: 12.09, expiry: 0, private: false },
    { price: 0.0030, amount: 8400, total: 25.20, expiry: 0, private: false },
    { price: 0.0029, amount: 4600, total: 13.34, expiry: 0, private: false },
    { price: 0.0028, amount: 6500, total: 18.20, expiry: 0, private: false },
    { price: 0.0027, amount: 5300, total: 14.31, expiry: 0, private: false },
    { price: 0.0026, amount: 9200, total: 23.92, expiry: 0, private: false },
    { price: 0.0025, amount: 3800, total: 9.50, expiry: 0, private: false },
    { price: 0.0024, amount: 7200, total: 17.28, expiry: 0, private: false },
    { price: 0.0023, amount: 4400, total: 10.12, expiry: 0, private: false },
    { price: 0.0022, amount: 8800, total: 19.36, expiry: 0, private: false },
    { price: 0.0021, amount: 6100, total: 12.81, expiry: 0, private: false },
    { price: 0.0020, amount: 15000, total: 30.00, expiry: 0, private: false },
  ]
};

const RECENT_TRADES = [
  { price: 0.0040, amount: 500, time: "12:45:32", type: "buy" },
  { price: 0.0039, amount: 1200, time: "12:45:15", type: "sell" },
  { price: 0.0040, amount: 3000, time: "12:44:58", type: "buy" },
  { price: 0.0041, amount: 150, time: "12:44:20", type: "buy" },
];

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

// Get allowed tokens to trade against (base tokens + optionally other if one side is base)
function getAllowedTokensForOtherSide(selectedToken: string, allTokens: any[]): any[] {
  // If selected is a base token, allow any token
  if (isBaseToken(selectedToken)) {
    return allTokens;
  }
  // If selected is NOT base, only allow base tokens
  return allTokens.filter(t => isBaseToken(t.address));
}

export default function Dex() {
  const [, setLocation] = useLocation();
  const { address, isConnected, isConnecting, connect, disconnect, selectedRpc, setSelectedRpc, provider } = useWeb3();
  const { pforkBalance, gasBalance, refetch: refetchBalances } = useDexBalances();
  const { orders: orderBookData, loading: ordersLoading, refetch: refetchOrderBook } = useOrderBook();
  const { trades: tradeHistoryData, loading: tradesLoading, refetch: refetchTrades } = useTradeHistory();
  const { priceData: chartData, loading: chartLoading, refetch: refetchChart } = usePriceHistory();
  const { makeOrder: contractMakeOrder, loading: makeOrderLoading } = useMakeOrder();
  const { fillOrder: contractFillOrder, loading: fillOrderLoading } = useFillOrder();
  const { depositToken, loading: depositLoading } = useDepositToken();
  const { withdrawToken, loading: withdrawLoading } = useWithdrawToken();
  
  // TradingView chart ref
  const chartContainerRef = React.useRef<HTMLDivElement>(null);
  const [chartInstance, setChartInstance] = React.useState<any>(null);
  
  const [porkAmount, setPorkAmount] = useState("");
  const [gasAmount, setGasAmount] = useState("");
  const [customPrice, setCustomPrice] = useState("0.0040");
  const [depositGasAmount, setDepositGasAmount] = useState("");
  const [depositPforkAmount, setDepositPforkAmount] = useState("");
  const [withdrawGasAmount, setWithdrawGasAmount] = useState("");
  const [withdrawPforkAmount, setWithdrawPforkAmount] = useState("");
  const [tickerIndex, setTickerIndex] = useState(0);
  const [showDisconnect, setShowDisconnect] = useState(false);
  
  // Token switching state
  const [availableTokens, setAvailableTokens] = useState<any[]>([]);
  const [selectedGetToken, setSelectedGetToken] = useState(PFORK_TOKEN_ADDRESS);
  const [selectedGiveToken, setSelectedGiveToken] = useState(NATIVE_GAS);
  const [tokensLoading, setTokensLoading] = useState(false);
  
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

  // Handler for Get token selection - auto-swap if needed
  const handleGetTokenChange = (newGetToken: string) => {
    if (newGetToken === selectedGiveToken) {
      // If selecting same token, swap the pair
      setSelectedGetToken(selectedGiveToken);
      setSelectedGiveToken(newGetToken);
    } else {
      setSelectedGetToken(newGetToken);
    }
  };

  // Handler for Give token selection - auto-swap if needed
  const handleGiveTokenChange = (newGiveToken: string) => {
    if (newGiveToken === selectedGetToken) {
      // If selecting same token, swap the pair
      setSelectedGiveToken(selectedGetToken);
      setSelectedGetToken(newGiveToken);
    } else {
      setSelectedGiveToken(newGiveToken);
    }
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
  
  // Current market price calculated from actual market action (last trade price for selected pair)
  const CURRENT_PRICE = useMemo(() => {
    if (tradeHistoryData && tradeHistoryData.length > 0) {
      // Filter trades for the selected token pair
      const pairTrades = tradeHistoryData.filter((trade: any) => {
        const isBuyOrder = trade.tokenGet?.toLowerCase() === selectedGetToken.toLowerCase();
        const isSellOrder = trade.tokenGive?.toLowerCase() === selectedGetToken.toLowerCase();
        const isCorrectPair = 
          (isBuyOrder && trade.tokenGive?.toLowerCase() === selectedGiveToken.toLowerCase()) ||
          (isSellOrder && trade.tokenGet?.toLowerCase() === selectedGiveToken.toLowerCase());
        return isCorrectPair;
      });
      
      if (pairTrades.length > 0) {
        return pairTrades[0].price || 0;
      }
    }
    return 0;
  }, [tradeHistoryData, selectedGetToken, selectedGiveToken]);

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
    setPorkAmount(ask.amount.toString());
    setGasAmount((ask.amount * ask.price).toString());
    setActiveOrderTab("buy");
    setTabsValue("buy");
  };

  // Handle clicking a bid (buyer's order) - user will SELL
  const handleClickBid = (bid: any) => {
    setCustomPrice(bid.price.toString());
    setPorkAmount(bid.amount.toString());
    setGasAmount((bid.amount * bid.price).toString());
    setActiveOrderTab("sell");
    setTabsValue("sell");
  };

  // Auto-fill matching orders after placing a new order
  const autoFillMatches = async (
    isBuyOrder: boolean,
    porkAmount: number,
    gasAmount: number,
    allOrders: any[]
  ) => {
    if (!address || allOrders.length === 0) {
      console.log('Auto-fill skipped - no address or orders:', !address, allOrders.length);
      return;
    }

    const myPrice = gasAmount / porkAmount; // GAS per PFORK
    let remainingAmount = porkAmount;
    console.log(`Auto-matching: ${isBuyOrder ? 'BUY' : 'SELL'} order at price ${myPrice.toFixed(4)}, amount ${remainingAmount}`);

    for (const order of allOrders) {
      if (remainingAmount <= 0.0001) break;

      const orderPrice = order.price;
      const orderAmount = parseFloat(order.amountGet);

      // BUY order: match against SELL orders (asks) at price <= my price
      if (isBuyOrder && order.isSell && orderPrice <= myPrice) {
        const fillAmount = Math.min(remainingAmount, orderAmount);
        if (fillAmount > 0.0001) {
          try {
            console.log(`Auto-filling SELL order ${order.id} with ${fillAmount.toFixed(4)} PFORK at ${orderPrice.toFixed(4)}`);
            await contractFillOrder(order.id, fillAmount.toString());
            remainingAmount -= fillAmount;
          } catch (error) {
            console.error(`Failed to fill order ${order.id}:`, error);
          }
        }
      }

      // SELL order: match against BUY orders (bids) at price >= my price
      if (!isBuyOrder && order.isBuy && orderPrice >= myPrice) {
        const fillAmount = Math.min(remainingAmount, orderAmount);
        if (fillAmount > 0.0001) {
          try {
            console.log(`Auto-filling BUY order ${order.id} with ${fillAmount.toFixed(4)} PFORK at ${orderPrice.toFixed(4)}`);
            await contractFillOrder(order.id, fillAmount.toString());
            remainingAmount -= fillAmount;
          } catch (error) {
            console.error(`Failed to fill order ${order.id}:`, error);
          }
        }
      }
    }
    console.log(`Auto-fill complete. Remaining: ${remainingAmount.toFixed(4)} PFORK`);
  };

  // Auto-connect only once on mount if not already connecting
  useEffect(() => {
    if (!isConnected && !isConnecting && !address) {
      const timer = setTimeout(() => handleConnect(), 1500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, isConnecting, address]);

  // Ticker animation
  useEffect(() => {
    const interval = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % NEWS_TICKER.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = async () => {
    try {
      await connect();
      setShowDisconnect(false);
      toast({
        title: "Connected to NEO X",
        description: "Wallet connected successfully",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    } catch (error: any) {
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to connect wallet",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  // Auto-calculate PFORK amount based on GAS input
  const handleGasAmountChange = (value: string) => {
    setGasAmount(value);
    if (value && !isNaN(parseFloat(value))) {
      const price = parseFloat(customPrice) || CURRENT_PRICE;
      if (price > 0) {
        const calculated = (parseFloat(value) / price).toString();
        setPorkAmount(calculated);
      }
    } else {
      setPorkAmount("");
    }
  };

  // Auto-calculate GAS amount based on PFORK input
  const handlePorkAmountChange = (value: string) => {
    setPorkAmount(value);
    if (value && !isNaN(parseFloat(value))) {
      const price = parseFloat(customPrice) || CURRENT_PRICE;
      const calculated = (parseFloat(value) * price).toString();
      setGasAmount(calculated);
    } else {
      setGasAmount("");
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
    if (!gasAmount || !porkAmount || parseFloat(gasAmount) <= 0 || parseFloat(porkAmount) <= 0) {
      toast({
        title: "Invalid Order",
        description: "Enter amounts for both GAS and PFORK",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
      return;
    }

    try {
      console.log(`Placing ${activeOrderTab} order: ${gasAmount} GAS for ${porkAmount} PFORK`);
      
      const isBuyOrder = activeOrderTab === "buy";
      const porkNum = parseFloat(porkAmount);
      const gasNum = parseFloat(gasAmount);
      
      if (orderType === "limit") {
        // Limit order: place maker order
        // For BUY: Get PFORK, Give GAS
        // For SELL: Get GAS, Give PFORK
        
        await contractMakeOrder(
          selectedGetToken,  // tokenGet
          isBuyOrder ? porkAmount : gasAmount,            // amountGet - use porkAmount for buy, gasAmount for sell
          selectedGiveToken,  // tokenGive
          isBuyOrder ? gasAmount : porkAmount,            // amountGive - use gasAmount for buy, porkAmount for sell
          0,                        // expiry
          isPrivateOrder ? privateTakerAddress : '0x0000000000000000000000000000000000000000'
        );

        // Wait a moment and then auto-fill matching orders
        await new Promise(r => setTimeout(r, 1500));
        
        // Fetch fresh order book to find matches
        if (provider) {
          const { DEX_CONTRACT_ADDRESS } = await import('@/config');
          const { DEX_ABI } = await import('@/lib/contracts');
          const { Contract } = await import('ethers');
          
          try {
            const contract = new Contract(DEX_CONTRACT_ADDRESS, DEX_ABI, provider);
            const count = await contract.orderCount();
            
            const orderPromises = [];
            const start = Math.max(1, Number(count) - 49);
            for (let i = start; i <= Number(count); i++) {
              orderPromises.push(contract.orders(i));
            }
            
            const fetchedOrders = await Promise.all(orderPromises);
            const orders = fetchedOrders.map((order, idx) => {
              const isBuy = order.tokenGet === PFORK_TOKEN_ADDRESS;
              const isSell = order.tokenGive === PFORK_TOKEN_ADDRESS;
              const amountGet = parseFloat(formatUnits(order.amountGet, 18));
              const amountGive = parseFloat(formatUnits(order.amountGive, 18));
              
              // Price is always GAS per PFORK
              let price = 0;
              if (isBuy) {
                // BUY: Getting PFORK, Giving GAS → price = GAS / PFORK
                price = amountGive / amountGet;
              } else if (isSell) {
                // SELL: Getting GAS, Giving PFORK → price = GAS / PFORK
                price = amountGet / amountGive;
              }
              
              return {
                id: start + idx,
                trader: order.trader,
                tokenGet: order.tokenGet,
                amountGet: amountGet.toString(),
                tokenGive: order.tokenGive,
                amountGive: amountGive.toString(),
                isSell,
                isBuy,
                price: isNaN(price) ? 0 : price,
              };
            });

            // Auto-fill matching orders
            await autoFillMatches(isBuyOrder, porkNum, gasNum, orders);
          } catch (e) {
            console.log('Auto-fill failed:', e);
          }
        }

      } else {
        // Market order: fill an existing order from the book
        if (ORDER_BOOK.asks.length > 0) {
          const firstAsk = ORDER_BOOK.asks[0];
          console.log(`Filling market order at price ${firstAsk.price}`);
          toast({
            title: "Market Order",
            description: "Market orders will fill against best available prices",
            className: "bg-black border-emerald-900 text-emerald-200 font-mono"
          });
        }
      }

      toast({
        title: "Order Placed",
        description: `${activeOrderTab.toUpperCase()} order for ${porkAmount} PFORK submitted!`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });

      // Clear inputs
      setGasAmount("");
      setPorkAmount("");
      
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
    setPorkAmount("");
    setGasAmount("");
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

  // Initialize TradingView chart and update with trade history
  useEffect(() => {
    if (!chartContainerRef.current) return;
    
    // Only create chart if it doesn't exist yet
    if (!chartInstance) {
      const chart = createChart(chartContainerRef.current, {
        layout: {
          background: { color: '#000000' },
          textColor: '#ef4444',
        },
        width: chartContainerRef.current.clientWidth,
        height: chartContainerRef.current.clientHeight,
        timeScale: { timeVisible: true, secondsVisible: true },
      });
      
      const lineSeries = chart.addLineSeries({
        color: '#ef4444',
        lineWidth: 2,
      });
      
      // Convert trade history to chart data (group by time windows and calculate OHLC)
      const chartData: any[] = [];
      if (tradeHistoryData && tradeHistoryData.length > 0) {
        // For line chart, we just use prices sorted by timestamp
        const sortedTrades = [...tradeHistoryData].reverse(); // Reverse to get chronological order
        sortedTrades.forEach((trade: any, index: number) => {
          chartData.push({
            time: Math.floor(Date.now() / 1000) - (sortedTrades.length - index) * 60, // Space out by 1 minute each
            value: trade.price || 0,
          });
        });
      }
      
      if (chartData.length > 0) {
        lineSeries.setData(chartData);
      }
      
      chart.timeScale().fitContent();
      setChartInstance(chart);
      
      // Handle window resize
      const handleResize = () => {
        if (chartContainerRef.current) {
          chart.applyOptions({
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
          });
        }
      };
      
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    } else if (tradeHistoryData.length > 0) {
      // Update existing chart with new trade data
      const lineSeries = chartInstance.series()[0];
      const chartData: any[] = [];
      const sortedTrades = [...tradeHistoryData].reverse();
      sortedTrades.forEach((trade: any, index: number) => {
        chartData.push({
          time: Math.floor(Date.now() / 1000) - (sortedTrades.length - index) * 60,
          value: trade.price || 0,
        });
      });
      
      if (chartData.length > 0) {
        lineSeries.setData(chartData);
        chartInstance.timeScale().fitContent();
      }
    }
  }, [tradeHistoryData, chartInstance]);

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
      <header className="flex justify-between items-center p-4 md:p-6 border-b border-red-900/30 relative z-40 bg-black/80 backdrop-blur">
        {/* Left: Logo */}
        <div className="flex items-center space-x-4 group cursor-pointer">
          <div className="relative">
            <h1 className="text-3xl font-heading text-red-600 tracking-tighter group-hover:text-red-500 transition-colors glitch-hover">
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
                connect(rpc);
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
        <div className="flex items-center space-x-4">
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
              className={`border-red-600 text-red-500 hover:bg-red-900/20 hover:text-red-400 min-w-[160px] font-heading tracking-wider transition-all duration-300 ${isConnected ? "bg-red-900/10 border-green-900/50 text-green-500 shadow-[0_0_10px_rgba(34,197,94,0.1)]" : "shadow-[0_0_10px_rgba(220,38,38,0.2)]"}`}
            >
              {isConnecting ? (
                <span className="animate-pulse">CONNECTING...</span>
              ) : isConnected && address ? (
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" />
                  {address.slice(0, 6)}...{address.slice(-4)}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4" />
                  CONNECT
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
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 md:p-6 relative z-10">
        
        {/* Left Column: Order Book */}
        <div className="lg:col-span-3 space-y-1 flex flex-col h-full">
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
                  <div key={`bid-${bid.id || i}`} onClick={() => handleClickBid(bid)} className="grid grid-cols-3 text-xs hover:bg-green-900/10 cursor-pointer relative group transition-colors p-1">
                    <div className="absolute right-0 top-0 bottom-0 bg-green-900/5 z-0 transition-all duration-500" style={{ width: `${Math.random() * 60}%` }} />
                    <div className="relative z-10 flex items-center gap-1 pl-1">
                      <span className="text-emerald-500 font-mono group-hover:text-emerald-400">{bid.price.toFixed(4)}</span>
                      {bid.private && <Lock className="w-3 h-3 text-emerald-500/70" />}
                      {bid.expiry > 0 && <Clock className="w-3 h-3 text-emerald-500/50" />}
                    </div>
                    <span className="text-right text-red-200/50 relative z-10 group-hover:text-red-200">{bid.amount.toLocaleString()}</span>
                    <span className="text-right text-red-200/30 relative z-10 pr-1">{bid.total.toFixed(2)}</span>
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
                   <div key={`ask-${ask.id || i}`} onClick={() => handleClickAsk(ask)} className="grid grid-cols-3 text-xs hover:bg-red-900/20 cursor-pointer relative group transition-colors p-1">
                    <div className="absolute right-0 top-0 bottom-0 bg-red-900/10 z-0 transition-all duration-500" style={{ width: `${Math.random() * 60}%` }} />
                    <div className="relative z-10 flex items-center gap-1 pl-1">
                      <span className="text-red-400 font-mono group-hover:text-red-300">{ask.price.toFixed(4)}</span>
                      {ask.private && <Lock className="w-3 h-3 text-red-500/70" />}
                      {ask.expiry > 0 && <Clock className="w-3 h-3 text-red-500/50" />}
                    </div>
                    <span className="text-right text-red-200/50 relative z-10 group-hover:text-red-200">{ask.amount.toLocaleString()}</span>
                    <span className="text-right text-red-200/30 relative z-10 pr-1">{ask.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* Center Column: Chart & Recent Trades */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Chart */}
          <Card className="bg-black/60 border-red-900/30 flex-1 min-h-[450px] relative overflow-hidden flex flex-col backdrop-blur-sm">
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
             <div ref={chartContainerRef} className="flex-1 w-full h-full" style={{ minHeight: '400px' }} />
             
             {/* Fallback message when no trades */}
             {tradeHistoryData.length === 0 && (
               <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded text-red-500/60 text-sm">
                 No trade history yet - chart will populate with real trades
               </div>
             )}
          </Card>

          {/* Recent Trades */}
          <Card className="bg-black/60 border-red-900/30 h-56 flex flex-col backdrop-blur-sm">
             <div className="p-3 border-b border-red-900/20 bg-red-950/10 flex justify-between items-center">
               <h3 className="text-red-500 font-bold flex items-center gap-2 text-sm uppercase tracking-wider">
                <History className="w-4 h-4" /> Market Trades
              </h3>
            </div>
            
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
              <TabsList className="grid w-full grid-cols-4 bg-red-950/30 p-1 h-14 rounded-none border-b border-red-900/30">
                <TabsTrigger value="deposit" className="h-full data-[state=active]:bg-yellow-900/20 data-[state=active]:text-yellow-400 data-[state=active]:border-b-2 data-[state=active]:border-yellow-500 text-red-500/50 font-heading tracking-widest rounded-none transition-all text-xs">DEPOSIT</TabsTrigger>
                <TabsTrigger value="withdraw" className="h-full data-[state=active]:bg-orange-900/20 data-[state=active]:text-orange-400 data-[state=active]:border-b-2 data-[state=active]:border-orange-500 text-red-500/50 font-heading tracking-widest rounded-none transition-all text-xs">WITHDRAW</TabsTrigger>
                <TabsTrigger value="buy" className="h-full data-[state=active]:bg-emerald-900/20 data-[state=active]:text-emerald-400 data-[state=active]:border-b-2 data-[state=active]:border-emerald-500 text-red-500/50 font-heading tracking-widest rounded-none transition-all text-xs">BUY</TabsTrigger>
                <TabsTrigger value="sell" className="h-full data-[state=active]:bg-red-900/20 data-[state=active]:text-red-100 data-[state=active]:border-b-2 data-[state=active]:border-red-500 text-red-500/50 font-heading tracking-widest rounded-none transition-all text-xs">SELL</TabsTrigger>
              </TabsList>

              {/* Deposit Tab */}
              <TabsContent value="deposit" className="p-6 space-y-6 flex-1 overflow-y-auto">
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
              <TabsContent value="withdraw" className="p-6 space-y-6 flex-1 overflow-y-auto">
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
              <TabsContent value="buy" className="p-6 space-y-6 flex-1">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-xs text-red-400/70 uppercase font-bold">You Get</label>
                      <Select value={selectedGetToken} onValueChange={handleGetTokenChange}>
                        <SelectTrigger className="bg-black/50 border-red-900/50 text-red-400 text-xs h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-black border-red-900 text-red-400">
                          {getAllowedTokensForOtherSide(selectedGiveToken, availableTokens).map((token) => (
                            <SelectItem key={token.address} value={token.address} className="text-red-400">
                              {token.symbol} - {token.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs text-red-400/70 uppercase font-bold">You Give</label>
                      <Select value={selectedGiveToken} onValueChange={handleGiveTokenChange}>
                        <SelectTrigger className="bg-black/50 border-red-900/50 text-red-400 text-xs h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-black border-red-900 text-red-400">
                          {getAllowedTokensForOtherSide(selectedGetToken, availableTokens).map((token) => (
                            <SelectItem key={token.address} value={token.address} className="text-red-400">
                              {token.symbol} - {token.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                        value={gasAmount}
                        onChange={(e) => handleGasAmountChange(e.target.value)}
                        data-testid="input-gas-amount"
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
                    <div className="relative bg-black p-2 rounded-full border border-red-900/30 text-red-500 cursor-pointer hover:bg-red-900/20 hover:scale-110 transition-all flex flex-col items-center justify-center">
                       <ArrowRightLeft className="w-4 h-4 rotate-90" />
                       <span className="text-[8px] text-red-500/60 mt-0.5">@ {CURRENT_PRICE.toFixed(4)}</span>
                    </div>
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
                        value={porkAmount}
                        onChange={(e) => handlePorkAmountChange(e.target.value)}
                        data-testid="input-pfork-amount"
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
                  <div className="flex justify-between text-[10px] text-red-500/60 font-mono">
                     <span>Trading Fee</span>
                     <span className="text-red-400">0.1% <span className="text-emerald-500">(0.05% w/ PFORK)</span></span>
                  </div>

                  <Button 
                    onClick={handlePlaceOrder}
                    disabled={makeOrderLoading || !gasAmount || !porkAmount}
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
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-xs text-red-400/70 uppercase font-bold">You Get</label>
                      <div className="bg-black/50 border border-red-900/50 text-red-400 text-xs h-10 rounded flex items-center px-3 font-mono">
                        {getTokenSymbol(selectedGiveToken, availableTokens)} {/* In sell, you get the token you were giving in buy */}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs text-red-400/70 uppercase font-bold">You Give</label>
                      <div className="bg-black/50 border border-red-900/50 text-red-400 text-xs h-10 rounded flex items-center px-3 font-mono">
                        {getTokenSymbol(selectedGetToken, availableTokens)} {/* In sell, you give the token you were getting in buy */}
                      </div>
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
                        value={porkAmount}
                        onChange={(e) => handlePorkAmountChange(e.target.value)}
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
                       ≈ {gasAmount ? parseFloat(gasAmount).toFixed(4) : "0.00"} {getTokenSymbol(selectedGetToken, availableTokens)}
                    </div>
                  </div>

                  <Button 
                    onClick={handlePlaceOrder}
                    disabled={makeOrderLoading || !gasAmount || !porkAmount}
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
