import React, { useState } from 'react';
import { X, Wallet, ShieldCheck, Check, AlertCircle, ArrowRight, ExternalLink, RefreshCw } from 'lucide-react';
import { WalletState, BlockchainService, SEPOLIA_CHAIN_ID_DECIMAL, SEPOLIA_EXPLORER_BASE } from '../services/blockchain';

interface WalletConnectModalProps {
  wallet: WalletState;
  currentRole: 'tenant' | 'landlord' | 'admin';
  onUpdateWallet: (wallet: WalletState) => void;
  onClose: () => void;
}

export const WalletConnectModal: React.FC<WalletConnectModalProps> = ({
  wallet,
  currentRole,
  onUpdateWallet,
  onClose
}) => {
  const [connecting, setConnecting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnectMetaMask = async () => {
    setConnecting(true);
    setError(null);
    try {
      const state = await BlockchainService.connectMetaMask();
      onUpdateWallet(state);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to connect MetaMask');
    } finally {
      setConnecting(false);
    }
  };

  const handleSwitchToSepolia = async () => {
    const success = await BlockchainService.switchToSepolia();
    if (success) {
      handleConnectMetaMask();
    } else {
      setError('Could not switch to Sepolia network. Please switch manually in MetaMask.');
    }
  };

  const handleSelectSimulatedWallet = (type: 'tenant' | 'landlord' | 'admin') => {
    let address = '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688';
    let balance = '4.500';

    if (type === 'landlord') {
      address = '0x92b957754b2a8D67280a8F7523f2d642e64f691e';
      balance = '12.800';
    } else if (type === 'admin') {
      address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
      balance = '8.250';
    }

    onUpdateWallet({
      isConnected: true,
      address,
      chainId: SEPOLIA_CHAIN_ID_DECIMAL,
      networkName: 'Sepolia (Academic Testnet)',
      balanceEth: balance,
      isSepolia: true,
      providerType: 'academic_testnet',
      error: null
    });
    onClose();
  };

  const handleDisconnect = () => {
    onUpdateWallet({
      isConnected: false,
      address: null,
      chainId: null,
      networkName: null,
      balanceEth: null,
      isSepolia: false,
      providerType: null,
      error: null
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-[#E4E9E4] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-[#E4E9E4] flex items-center justify-between bg-[#F8F7F2]/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#123B32] text-[#D9A441] rounded-xl shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#123B32] text-sm">Web3 Financial Account</h3>
              <p className="text-[11px] text-[#78817C]">Ethereum Sepolia Escrow Provider</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#78817C] hover:text-[#202824] rounded-xl hover:bg-[#E4E9E4]/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {wallet.isConnected ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#78817C]">Status</span>
                  <span className="font-bold text-[#123B32] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#218C68] inline-block"></span>
                    Connected ({wallet.providerType === 'metamask' ? 'MetaMask' : 'Academic Node'})
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#78817C]">Network</span>
                  <span className="font-mono font-semibold text-[#202824]">{wallet.networkName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#78817C]">Address</span>
                  <span className="font-mono font-bold text-[#123B32] break-all text-[11px]">
                    {wallet.address}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#78817C]">Testnet Balance</span>
                  <span className="font-mono font-extrabold text-[#123B32] text-sm">
                    {wallet.balanceEth} Sepolia ETH
                  </span>
                </div>
              </div>

              {!wallet.isSepolia && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold mb-1">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>Wrong Network Detected</span>
                  </div>
                  <p className="text-[11px] mb-2">Smart Rental smart contracts operate on Ethereum Sepolia Testnet.</p>
                  <button
                    onClick={handleSwitchToSepolia}
                    className="px-3.5 py-1.5 bg-amber-600 text-white font-bold rounded-lg text-xs hover:bg-amber-700"
                  >
                    Switch to Sepolia
                  </button>
                </div>
              )}

              <button
                onClick={handleDisconnect}
                className="w-full py-2.5 bg-[#F8F7F2] hover:bg-[#E4E9E4] text-[#202824] font-bold rounded-xl text-xs transition-colors border border-[#E4E9E4]"
              >
                Disconnect Wallet
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Option A: MetaMask */}
              <button
                onClick={handleConnectMetaMask}
                disabled={connecting}
                className="w-full p-4 rounded-2xl border border-[#E4E9E4] hover:border-[#218C68] hover:bg-[#F8F7F2] transition-all flex items-center justify-between text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 font-bold text-base shadow-xs">
                    🦊
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#202824] group-hover:text-[#123B32]">
                      MetaMask Extension
                    </div>
                    <div className="text-[11px] text-[#78817C]">Direct connection to Sepolia Testnet</div>
                  </div>
                </div>
                {connecting ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-[#218C68]" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-[#78817C] group-hover:text-[#123B32]" />
                )}
              </button>

              {/* Option B: Role-Scoped Academic Testnet Node Simulator */}
              <div className="pt-2">
                <div className="text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-2 font-mono">
                  Or Connect Active Role Demonstration Wallet:
                </div>

                <div className="space-y-2">
                  {currentRole === 'tenant' && (
                    <button
                      type="button"
                      onClick={() => handleSelectSimulatedWallet('tenant')}
                      className="w-full p-3 rounded-xl border border-[#E4E9E4] hover:bg-[#F8F7F2] hover:border-[#218C68] text-left flex items-center justify-between text-xs transition-colors"
                    >
                      <div>
                        <span className="font-bold text-[#202824]">Tenant Verification Profile</span>
                        <span className="block text-[11px] font-mono text-[#78817C]">0x71C8...0688 (4.50 SEP ETH)</span>
                      </div>
                      <span className="text-[11px] font-bold text-[#218C68]">Connect</span>
                    </button>
                  )}

                  {currentRole === 'landlord' && (
                    <button
                      type="button"
                      onClick={() => handleSelectSimulatedWallet('landlord')}
                      className="w-full p-3 rounded-xl border border-[#E4E9E4] hover:bg-[#F8F7F2] hover:border-[#218C68] text-left flex items-center justify-between text-xs transition-colors"
                    >
                      <div>
                        <span className="font-bold text-[#202824]">Landlord Principal Profile</span>
                        <span className="block text-[11px] font-mono text-[#78817C]">0x92B9...691E (12.80 SEP ETH)</span>
                      </div>
                      <span className="text-[11px] font-bold text-[#218C68]">Connect</span>
                    </button>
                  )}

                  {currentRole === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleSelectSimulatedWallet('admin')}
                      className="w-full p-3 rounded-xl border border-[#E4E9E4] hover:bg-[#F8F7F2] hover:border-[#218C68] text-left flex items-center justify-between text-xs transition-colors"
                    >
                      <div>
                        <span className="font-bold text-[#202824]">Administrator Arbitrator Profile</span>
                        <span className="block text-[11px] font-mono text-[#78817C]">0x3C44...93BC (8.25 SEP ETH)</span>
                      </div>
                      <span className="text-[11px] font-bold text-[#218C68]">Connect</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Academic Boundary Note */}
          <div className="pt-2.5 text-[10px] text-[#78817C] leading-relaxed border-t border-[#E4E9E4]">
            Smart Rental operates strictly using academic Ethereum Sepolia testnet tokens. No real fiat currency or mainnet cryptocurrency is accepted.
          </div>
        </div>
      </div>
    </div>
  );
};
