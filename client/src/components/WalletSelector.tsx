import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Wallet, QrCode } from 'lucide-react';

interface WalletSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectWallet: (walletType: 'metamask' | 'walletconnect') => void;
  isConnecting: boolean;
  hasMetaMask: boolean;
}

export function WalletSelector({ isOpen, onClose, onSelectWallet, isConnecting, hasMetaMask }: WalletSelectorProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-black border-red-900 text-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-red-500 font-heading tracking-wider">SELECT WALLET</DialogTitle>
          <DialogDescription className="text-gray-400">
            Choose how you want to connect to PforkDex
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-3 py-4">
          {hasMetaMask && (
            <Button
              onClick={() => {
                onSelectWallet('metamask');
                onClose();
              }}
              disabled={isConnecting}
              className="w-full bg-red-900/20 hover:bg-red-900/40 border border-red-600 text-red-500 font-heading tracking-wider h-12 transition-all duration-300 flex items-center justify-between px-6"
              data-testid="button-select-metamask"
            >
              <div className="flex items-center gap-3">
                <Wallet className="w-5 h-5" />
                <span>MetaMask</span>
              </div>
              <span className="text-xs text-gray-500">Browser Ext</span>
            </Button>
          )}
          
          <Button
            onClick={() => {
              onSelectWallet('walletconnect');
              onClose();
            }}
            disabled={isConnecting}
            className="w-full bg-blue-900/20 hover:bg-blue-900/40 border border-blue-600 text-blue-400 font-heading tracking-wider h-12 transition-all duration-300 flex items-center justify-between px-6"
            data-testid="button-select-walletconnect"
          >
            <div className="flex items-center gap-3">
              <QrCode className="w-5 h-5" />
              <span>WalletConnect</span>
            </div>
            <span className="text-xs text-gray-500">QR Code</span>
          </Button>
          
          {!hasMetaMask && (
            <div className="p-3 bg-yellow-900/10 border border-yellow-600/30 text-yellow-500 text-sm rounded text-center">
              MetaMask not detected. Use WalletConnect for mobile wallets.
            </div>
          )}
        </div>

        {isConnecting && (
          <div className="text-center text-sm text-gray-400">
            <div className="inline-block animate-spin">◐</div> Connecting...
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
