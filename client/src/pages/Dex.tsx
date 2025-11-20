import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRightLeft, TrendingUp, History, Wallet, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";

// Mock Data
const ORDER_BOOK = {
  asks: [
    { price: 0.0045, amount: 12500, total: 56.25 },
    { price: 0.0044, amount: 5000, total: 22.00 },
    { price: 0.0043, amount: 8900, total: 38.27 },
    { price: 0.0042, amount: 1500, total: 6.30 },
    { price: 0.0041, amount: 3200, total: 13.12 },
  ],
  bids: [
    { price: 0.0039, amount: 4500, total: 17.55 },
    { price: 0.0038, amount: 12000, total: 45.60 },
    { price: 0.0037, amount: 6700, total: 24.79 },
    { price: 0.0036, amount: 25000, total: 90.00 },
    { price: 0.0035, amount: 3300, total: 11.55 },
  ]
};

const RECENT_TRADES = [
  { price: 0.0040, amount: 500, time: "12:45:32", type: "buy" },
  { price: 0.0039, amount: 1200, time: "12:45:15", type: "sell" },
  { price: 0.0040, amount: 3000, time: "12:44:58", type: "buy" },
  { price: 0.0041, amount: 150, time: "12:44:20", type: "buy" },
];

export default function Dex() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [porkAmount, setPorkAmount] = useState("");
  const [gasAmount, setGasAmount] = useState("");

  // Simulate auto-connect on mount as requested
  useEffect(() => {
    const timer = setTimeout(() => {
      handleConnect();
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  const handleConnect = () => {
    setIsConnecting(true);
    // Simulate RPC connection delay
    setTimeout(() => {
      setIsConnected(true);
      setIsConnecting(false);
      toast({
        title: "Connected to NEO X",
        description: "RPC Endpoint: mainnet-5.rpc.banelabs.org",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-black text-red-50 font-mono p-4 md:p-6 crt-grid">
      {/* Header */}
      <header className="flex justify-between items-center mb-8 border-b border-red-900/30 pb-4">
        <div className="flex items-center space-x-4">
          <h1 className="text-3xl font-heading text-red-600 tracking-tighter">PFORK<span className="text-white">DEX</span></h1>
          <span className="hidden md:inline-block px-2 py-1 text-xs bg-red-900/20 text-red-400 border border-red-900 rounded">NEO X Mainnet</span>
        </div>
        <div className="flex items-center space-x-4">
          <div className="hidden md:flex flex-col items-end text-xs text-red-400/60">
            <span>RPC: mainnet-5.rpc.banelabs.org</span>
            <span>GAS: $4.20</span>
          </div>
          <Button 
            onClick={isConnected ? undefined : handleConnect}
            variant="outline" 
            className={`border-red-600 text-red-500 hover:bg-red-900/20 hover:text-red-400 min-w-[160px] ${isConnected ? "bg-red-900/10" : ""}`}
          >
            {isConnecting ? (
              <span className="animate-pulse">Connecting...</span>
            ) : isConnected ? (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full shadow-[0_0_10px_#22c55e]" />
                0x216...60F
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4" />
                Connect Wallet
              </div>
            )}
          </Button>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Order Book */}
        <div className="lg:col-span-3 space-y-1">
          <Card className="bg-black/50 border-red-900/30 p-4 h-full backdrop-blur-sm">
            <h3 className="text-red-500 font-bold mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Order Book
            </h3>
            
            <div className="grid grid-cols-3 text-xs text-red-400/50 mb-2 border-b border-red-900/20 pb-1">
              <span>Price (GAS)</span>
              <span className="text-right">Size (PFORK)</span>
              <span className="text-right">Total</span>
            </div>

            {/* Asks (Sells) - Red */}
            <div className="space-y-1 mb-4">
              {ORDER_BOOK.asks.slice().reverse().map((ask, i) => (
                <div key={i} className="grid grid-cols-3 text-xs hover:bg-red-900/10 cursor-pointer p-0.5">
                  <span className="text-red-400">{ask.price.toFixed(4)}</span>
                  <span className="text-right text-red-200/70">{ask.amount.toLocaleString()}</span>
                  <span className="text-right text-red-200/40">{ask.total.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="py-2 border-y border-red-900/20 flex justify-between items-center text-lg font-bold text-red-500 my-2">
              <span>0.0040 GAS</span>
              <span className="text-xs font-normal text-red-400/50">≈ $0.0168</span>
            </div>

            {/* Bids (Buys) - Green (but styled to fit theme, maybe teal or just brighter white/red?) Let's go with standard Green for financial clarity but muted */}
            <div className="space-y-1">
              {ORDER_BOOK.bids.map((bid, i) => (
                <div key={i} className="grid grid-cols-3 text-xs hover:bg-green-900/10 cursor-pointer p-0.5">
                  <span className="text-emerald-500">{bid.price.toFixed(4)}</span>
                  <span className="text-right text-red-200/70">{bid.amount.toLocaleString()}</span>
                  <span className="text-right text-red-200/40">{bid.total.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Center Column: Chart (Placeholder) & Recent Trades */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Chart Placeholder */}
          <Card className="bg-black/50 border-red-900/30 p-4 flex-1 min-h-[400px] relative overflow-hidden group">
             <div className="absolute inset-0 flex items-center justify-center text-red-900/20 font-heading text-6xl select-none">
                PFORK / GAS
             </div>
             <div className="absolute top-4 left-4 z-10 flex gap-4 text-xs">
               <span className="text-red-500 font-bold">1H</span>
               <span className="text-red-500/50 hover:text-red-500 cursor-pointer">4H</span>
               <span className="text-red-500/50 hover:text-red-500 cursor-pointer">1D</span>
               <span className="text-red-500/50 hover:text-red-500 cursor-pointer">1W</span>
             </div>
             {/* Simulated Chart Lines */}
             <svg className="w-full h-full absolute inset-0 pointer-events-none opacity-50" preserveAspectRatio="none">
               <path d="M0,300 Q100,250 200,280 T400,200 T600,220 T800,150 T1000,100" fill="none" stroke="#ef4444" strokeWidth="2" />
               <path d="M0,300 L1000,300 L1000,100 L0,100 Z" fill="url(#gradient)" opacity="0.1" />
               <defs>
                 <linearGradient id="gradient" x1="0%" y1="0%" x2="0%" y2="100%">
                   <stop offset="0%" stopColor="#ef4444" />
                   <stop offset="100%" stopColor="transparent" />
                 </linearGradient>
               </defs>
             </svg>
          </Card>

          {/* Recent Trades */}
          <Card className="bg-black/50 border-red-900/30 p-4 h-48">
             <h3 className="text-red-500 font-bold mb-4 flex items-center gap-2">
              <History className="w-4 h-4" /> Recent Trades
            </h3>
            <div className="grid grid-cols-4 text-xs text-red-400/50 mb-2 border-b border-red-900/20 pb-1">
              <span>Price (GAS)</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Time</span>
              <span className="text-right">Type</span>
            </div>
            <div className="space-y-1">
              {RECENT_TRADES.map((trade, i) => (
                <div key={i} className="grid grid-cols-4 text-xs hover:bg-red-900/10 p-0.5">
                  <span className={trade.type === 'buy' ? "text-emerald-500" : "text-red-400"}>{trade.price.toFixed(4)}</span>
                  <span className="text-right text-red-200/70">{trade.amount.toLocaleString()}</span>
                  <span className="text-right text-red-200/40">{trade.time}</span>
                  <span className={`text-right uppercase ${trade.type === 'buy' ? "text-emerald-500" : "text-red-400"}`}>{trade.type}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Column: Trade Form */}
        <div className="lg:col-span-3">
          <Card className="bg-black/80 border-red-600/50 p-6 h-full shadow-[0_0_30px_rgba(220,38,38,0.1)] backdrop-blur-md relative overflow-hidden">
            {/* Decor */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-600 to-transparent" />
            
            <Tabs defaultValue="buy" className="w-full">
              <TabsList className="grid w-full grid-cols-2 bg-red-900/20 mb-6">
                <TabsTrigger value="buy" className="data-[state=active]:bg-emerald-900/40 data-[state=active]:text-emerald-400 text-red-400">BUY</TabsTrigger>
                <TabsTrigger value="sell" className="data-[state=active]:bg-red-900/60 data-[state=active]:text-red-100 text-red-400">SELL</TabsTrigger>
              </TabsList>
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-red-400">
                    <span>Available</span>
                    <span>0.0000 GAS</span>
                  </div>
                  <div className="relative">
                    <Input 
                      type="number" 
                      placeholder="0.00"
                      className="bg-black border-red-900 text-right pr-16 text-lg font-mono focus-visible:ring-red-500"
                      value={gasAmount}
                      onChange={(e) => setGasAmount(e.target.value)}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">GAS</span>
                  </div>
                </div>

                <div className="flex justify-center text-red-500">
                  <ArrowRightLeft className="w-5 h-5 rotate-90" />
                </div>

                <div className="space-y-2">
                  <div className="relative">
                    <Input 
                      type="number" 
                      placeholder="0.00"
                      className="bg-black border-red-900 text-right pr-16 text-lg font-mono focus-visible:ring-red-500"
                      value={porkAmount}
                      onChange={(e) => setPorkAmount(e.target.value)}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-sm font-bold">PFORK</span>
                  </div>
                </div>

                <div className="pt-4">
                  <Button className="w-full bg-red-600 hover:bg-red-500 text-white font-heading text-lg tracking-widest py-6 shadow-[0_0_20px_rgba(220,38,38,0.4)] hover:shadow-[0_0_30px_rgba(220,38,38,0.6)] transition-all">
                    PLACE ORDER
                  </Button>
                </div>

                <div className="pt-4 text-xs text-center text-red-500/40 flex items-center justify-center gap-2">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Protected by Anti-MEV Technology</span>
                </div>
              </div>
            </Tabs>
          </Card>
        </div>

      </main>
    </div>
  );
}
