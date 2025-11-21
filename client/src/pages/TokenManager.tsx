import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Search, Trash2, Droplet, AlertCircle, Copy, Check, Shield, Loader } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useVerifyToken } from "@/hooks/useDexContract";
import { fetchTokenMetadata } from "@/lib/web3";

// Mock token list (could be from IPFS in production)
const VERIFIED_TOKENS = [
  { id: "pfork", name: "Pitchforks", ticker: "PFORK", address: "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", verified: true, supply: 1000000000 },
  { id: "gas", name: "Neo Gas", ticker: "GAS", address: "0x0000000000000000000000000000000000000000", verified: true, supply: 50000000 },
  { id: "wrapped", name: "Wrapped Neo", ticker: "wNEO", address: "0x1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a", verified: true, supply: 100000 },
  { id: "token2", name: "Token 2", ticker: "TOKEN2", address: "0x5fd410873b5bb8536b7f2dc4a0ff43888c81fb95", verified: false, supply: 0 },
];

interface Token {
  id: string;
  name: string;
  ticker: string;
  address: string;
  verified?: boolean;
  supply?: number;
}

export default function TokenManager() {
  const [tokens, setTokens] = useState<Token[]>(VERIFIED_TOKENS);
  const [searchQuery, setSearchQuery] = useState("");
  const [newTokenAddress, setNewTokenAddress] = useState("");
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const [liquidityAmount, setLiquidityAmount] = useState("");
  const [liquidityType, setLiquidityType] = useState<"PFORK" | "GAS">("PFORK");
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [fetchingMetadata, setFetchingMetadata] = useState(false);
  const { verifyToken, loading: verifyLoading } = useVerifyToken();

  const filteredTokens = useMemo(() => {
    return tokens.filter((token) =>
      token.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      token.ticker.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [tokens, searchQuery]);

  const handleAddToken = async () => {
    if (!newTokenAddress.trim()) {
      toast({
        title: "Invalid Address",
        description: "Please enter a valid contract address",
        className: "bg-red-950 border-red-900 text-red-200"
      });
      return;
    }

    setFetchingMetadata(true);
    try {
      const metadata = await fetchTokenMetadata(newTokenAddress);
      
      const newToken: Token = {
        id: `custom-${Date.now()}`,
        name: metadata?.name || `Token ${tokens.length + 1}`,
        ticker: metadata?.symbol || "???",
        address: newTokenAddress,
        verified: false,
        supply: 0,
      };

      setTokens([...tokens, newToken]);
      setNewTokenAddress("");
      toast({
        title: "Token Added",
        description: `${metadata?.symbol || "Token"} (${newTokenAddress.slice(0, 10)}...)`,
        className: "bg-black border-emerald-900 text-emerald-200"
      });
    } catch (error) {
      console.error('Error adding token:', error);
      toast({
        title: "Error",
        description: "Failed to fetch token metadata. Please check the address.",
        className: "bg-red-950 border-red-900 text-red-200"
      });
    } finally {
      setFetchingMetadata(false);
    }
  };

  const handleRemoveToken = (id: string) => {
    setTokens(tokens.filter((t) => t.id !== id));
    toast({
      title: "Token Removed",
      description: "Token deleted from your watchlist",
      className: "bg-black border-red-900 text-red-200"
    });
  };

  const handleAddLiquidity = () => {
    if (!liquidityAmount || !selectedToken) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a liquidity amount",
        className: "bg-red-950 border-red-900 text-red-200"
      });
      return;
    }

    toast({
      title: "Liquidity Pool Created",
      description: `Added ${liquidityAmount} ${liquidityType} to ${selectedToken.ticker} pair`,
      className: "bg-black border-emerald-900 text-emerald-200"
    });

    setLiquidityAmount("");
    setSelectedToken(null);
  };

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(address);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  const handleVerifyToken = async (token: Token) => {
    try {
      await verifyToken(token.address, true);
      
      // Update local token state
      setTokens(tokens.map(t => 
        t.id === token.id ? { ...t, verified: true } : t
      ));
      
      toast({
        title: "Token Verified",
        description: `${token.ticker} is now whitelisted on the DEX contract!`,
        className: "bg-black border-emerald-900 text-emerald-200 font-mono"
      });
    } catch (error: any) {
      console.error('Verify error:', error);
      toast({
        title: "Verification Failed",
        description: error?.message || "Failed to verify token on contract",
        variant: "destructive",
        className: "bg-black border-red-900 text-red-500 font-mono"
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Token Section */}
      <Dialog>
        <DialogTrigger asChild>
          <Button className="w-full bg-red-600 hover:bg-red-500 text-white font-heading tracking-wider py-6 flex gap-2">
            <Plus className="w-5 h-5" />
            ADD TOKEN
          </Button>
        </DialogTrigger>
        <DialogContent className="bg-black border-red-600 text-red-50 max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-red-600 tracking-widest uppercase">Add Custom Token</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-xs uppercase text-red-400 font-bold block mb-2">Contract Address</label>
              <Input
                placeholder="0x..."
                className="bg-black border-red-900 text-red-100 font-mono text-sm placeholder-red-900/50"
                value={newTokenAddress}
                onChange={(e) => setNewTokenAddress(e.target.value)}
              />
              <p className="text-xs text-red-400/60 mt-2">Enter the NEO X contract address. Data is stored locally.</p>
            </div>
            <Button
              onClick={handleAddToken}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-heading tracking-wider py-4"
            >
              VERIFY & ADD
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Search & Filter */}
      <div className="relative">
        <Search className="absolute left-3 top-3 w-4 h-4 text-red-500" />
        <Input
          placeholder="Search by name or ticker (e.g., PFORK, Pitchforks)..."
          className="bg-black/50 border-red-900/30 text-red-50 pl-10 text-sm"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Tokens Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AnimatePresence>
          {filteredTokens.map((token) => (
            <motion.div
              key={token.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <Card className="bg-black/60 border-red-900/30 p-4 hover:border-red-600/50 transition-colors relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-red-600 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-red-100 uppercase tracking-wider">{token.ticker}</h3>
                      {token.verified && (
                        <span className="text-xs bg-emerald-900/30 text-emerald-400 px-2 py-0.5 rounded border border-emerald-900">
                          ✓ VERIFIED
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-red-400/70">{token.name}</p>
                  </div>
                  <div className="flex gap-2">
                    {!token.verified && (
                      <Button
                        onClick={() => handleVerifyToken(token)}
                        disabled={verifyLoading}
                        variant="ghost"
                        className="text-emerald-500 hover:text-emerald-300 hover:bg-emerald-900/20 p-1 h-auto disabled:opacity-50"
                        title="Whitelist this token on DEX contract"
                      >
                        <Shield className="w-4 h-4" />
                      </Button>
                    )}
                    {!token.verified && (
                      <Button
                        onClick={() => handleRemoveToken(token.id)}
                        variant="ghost"
                        className="text-red-500 hover:text-red-300 hover:bg-red-900/20 p-1 h-auto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Address Display */}
                <div className="mb-4 bg-black/40 rounded p-2 border border-red-900/20">
                  <p className="text-[10px] text-red-500/50 uppercase tracking-wider mb-1">Contract</p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs text-red-200/80 font-mono truncate">{token.address}</code>
                    <button
                      onClick={() => copyAddress(token.address)}
                      className="text-red-500 hover:text-red-300 transition-colors flex-shrink-0"
                    >
                      {copiedAddress === token.address ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Add Liquidity Action */}
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      onClick={() => setSelectedToken(token)}
                      className="w-full bg-red-900/40 border border-red-600 text-red-300 hover:bg-red-900/60 font-mono text-xs py-2 flex gap-2 justify-center"
                    >
                      <Droplet className="w-3 h-3" />
                      ADD LIQUIDITY
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="bg-black border-red-600 text-red-50 max-w-lg">
                    <DialogHeader>
                      <DialogTitle className="font-heading text-2xl text-red-600 tracking-widest uppercase">
                        Add Liquidity: {selectedToken?.ticker}
                      </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div className="bg-red-950/20 border border-red-900/30 rounded p-3 flex gap-2 text-xs text-red-400">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>Liquidity providers earn swap fees. Commit capital responsibly.</span>
                      </div>

                      <div>
                        <label className="text-xs uppercase text-red-400 font-bold block mb-2">Pair Asset</label>
                        <div className="flex gap-2">
                          {["PFORK", "GAS"].map((type) => (
                            <button
                              key={type}
                              onClick={() => setLiquidityType(type as "PFORK" | "GAS")}
                              className={`flex-1 py-2 px-3 rounded border font-mono text-sm transition-all ${
                                liquidityType === type
                                  ? "bg-red-900/60 border-red-500 text-red-100"
                                  : "bg-black/40 border-red-900/30 text-red-400 hover:border-red-600"
                              }`}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs uppercase text-red-400 font-bold block mb-2">Amount to Deposit</label>
                        <Input
                          type="number"
                          placeholder="0.00"
                          className="bg-black border-red-900 text-right font-mono"
                          value={liquidityAmount}
                          onChange={(e) => setLiquidityAmount(e.target.value)}
                        />
                      </div>

                      <Button
                        onClick={handleAddLiquidity}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-heading tracking-wider py-4"
                      >
                        DEPLOY LIQUIDITY
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {filteredTokens.length === 0 && (
        <div className="text-center py-8">
          <p className="text-red-400/60 text-sm">No tokens found matching "{searchQuery}"</p>
        </div>
      )}
    </div>
  );
}
