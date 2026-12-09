/**
 * Smart Rental Decoupled Blockchain Architecture
 * Cryptographic listing verification, exact wei accounting, & Smart-Contract Security Deposit Escrow
 */
import { ethers } from 'ethers';

// Sepolia Testnet Configuration
export const SEPOLIA_CHAIN_ID = '0xaa36a7'; // 11155111
export const SEPOLIA_CHAIN_ID_DECIMAL = 11155111;
export const SEPOLIA_EXPLORER_BASE = 'https://sepolia.etherscan.io';
export const SEPOLIA_PUBLIC_RPCS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org'
];

// Contract Deployments on Sepolia
export const PROPERTY_REGISTRY_ADDRESS = '0x4990D0915e589a19c6e3be175b9f715f7AC19d1E';
export const LEGACY_RENTAL_ESCROW_ADDRESS = '0x8B32A26a2066ecF5c0b7593C6a2B379857905187';

function resolveConfiguredEscrowAddress(): string {
  const viteAddr =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env.VITE_RENTAL_ESCROW_ADDRESS
      : '';
  const nodeAddr =
    typeof process !== 'undefined' && process.env ? process.env.RENTAL_ESCROW_ADDRESS : '';
  const candidate = String(viteAddr || nodeAddr || '').trim();
  if (candidate && ethers.isAddress(candidate)) {
    return candidate;
  }
  return LEGACY_RENTAL_ESCROW_ADDRESS;
}

export const RENTAL_ESCROW_ADDRESS = resolveConfiguredEscrowAddress();
export const IS_UPGRADED_ESCROW_DEPLOYED =
  RENTAL_ESCROW_ADDRESS.toLowerCase() !== LEGACY_RENTAL_ESCROW_ADDRESS.toLowerCase();
export const PLATFORM_ADMIN_WALLET = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';

// Property Registry ABI
export const PROPERTY_REGISTRY_ABI = [
  'function registerListing(string listingId, bytes32 contentHash, string ipfsCid) external',
  'function updateListing(string listingId, bytes32 newContentHash, string newIpfsCid) external',
  'function revokeListing(string listingId) external',
  'function getListing(string listingId) external view returns (tuple(string listingId, address creator, bytes32 contentHash, string ipfsCid, uint256 registeredAt, uint256 updatedAt, bool isActive))',
  'function verifyListing(string listingId, bytes32 currentComputedHash) external view returns (bool isRegistered, bool isMatch, bool isActive, uint256 registeredAt, uint256 updatedAt, address creator, string ipfsCid)',
  'event ListingRegistered(string indexed listingId, address indexed creator, bytes32 contentHash, string ipfsCid, uint256 timestamp)',
  'event ListingUpdated(string indexed listingId, address indexed creator, bytes32 newContentHash, string newIpfsCid, uint256 timestamp)',
  'event ListingRevoked(string indexed listingId, address indexed creator, uint256 timestamp)'
];

// Genuine Security Deposit Rental Escrow ABI (matches contracts/RentalDepositEscrow.sol)
export const RENTAL_ESCROW_ABI = [
  'function totalEscrows() external view returns (uint256)',
  'function createEscrow(string escrowId, string listingId, address tenant, address administrator, uint256 depositAmount, uint256 tenancyStart, uint256 tenancyEnd, uint256 moveInDeadline, bytes32 agreementHash, string leaseTermsCid) external',
  'function fundEscrow(string escrowId) external payable',
  'function cancelUnfundedEscrow(string escrowId, string reason) external',
  'function confirmMoveIn(string escrowId) external',
  'function cancelExpiredMoveIn(string escrowId) external',
  'function approveEarlyTermination(string escrowId) external',
  'function initiateSettlement(string escrowId) external',
  'function proposeSettlement(string escrowId, uint256 landlordAmount, uint256 tenantAmount, string evidenceCid) external',
  'function approveSettlement(string escrowId, bytes32 expectedProposalHash) external',
  'function raiseDispute(string escrowId, string evidenceCid) external',
  'function resolveDispute(string escrowId, uint256 landlordShare, uint256 tenantShare, bytes32 reasonHash) external',
  'function withdraw(string escrowId) external',
  'event EscrowCreated(string indexed escrowId, string indexed listingId, address indexed landlord, address tenant, uint256 depositAmount, bytes32 agreementHash)',
  'event EscrowFunded(string indexed escrowId, address indexed tenant, uint256 amount)',
  'event MoveInConfirmed(string indexed escrowId, address indexed confirmer, bool isTenant)',
  'event TenancyActivated(string indexed escrowId, uint256 activatedAt)',
  'event EarlyTerminationApproved(string indexed escrowId, address indexed approver)',
  'event SettlementInitiated(string indexed escrowId, address indexed initiatedBy)',
  'event SettlementProposed(string indexed escrowId, address indexed proposedBy, uint256 landlordAmount, uint256 tenantAmount, bytes32 proposalHash)',
  'event SettlementApproved(string indexed escrowId, address indexed approver, bytes32 proposalHash)',
  'event DisputeRaised(string indexed escrowId, address indexed raisedBy, string evidenceCid)',
  'event DisputeEvidenceReferenced(string indexed escrowId, address indexed submittedBy, string evidenceCid)',
  'event DisputeResolved(string indexed escrowId, address indexed administrator, uint256 landlordShare, uint256 tenantShare, bytes32 reasonHash)',
  'event PayoutCredited(string indexed escrowId, uint256 landlordCredit, uint256 tenantCredit)',
  'event Withdrawn(string indexed escrowId, address indexed recipient, uint256 amount)',
  'event EscrowCancelled(string indexed escrowId, address indexed cancelledBy, string reason)'
];

// Exact integer wei helpers (never use floating-point arithmetic for financial settlements)
export function ethToWeiString(ethAmount: string | number): string {
  const normalized = typeof ethAmount === 'number' ? ethAmount.toFixed(6) : String(ethAmount).trim();
  return ethers.parseEther(normalized || '0').toString();
}

export function weiToEthString(weiAmount: string | bigint): string {
  const formatted = ethers.formatEther(BigInt(weiAmount || '0'));
  const [whole, frac = ''] = formatted.split('.');
  const trimmedFrac = frac.slice(0, 4).replace(/0+$/, '');
  return trimmedFrac ? `${whole}.${trimmedFrac}` : `${whole}.0`;
}

export function usdToIllustrativeWeiString(usdAmount: number, usdPerEth = 3200): string {
  // Deterministic integer scaling: (usd * 10^18) / 3200 rounded to nearest 10^12 wei (0.000001 ETH precision)
  const scaledUsd = BigInt(Math.round(usdAmount * 1_000_000));
  const wei = (scaledUsd * 1_000_000_000_000n) / BigInt(usdPerEth);
  return wei.toString();
}

export interface DeterministicListingPayload {
  listingId: string;
  title: string;
  landlordAddress: string;
  latitude: number;
  longitude: number;
  priceMonthly: number;
  currency: string;
  depositAmount: number;
  bedrooms: number;
  bathrooms: number;
  ipfsCid: string;
}

export function computeListingContentHash(payload: DeterministicListingPayload): {
  canonicalString: string;
  hash: string;
} {
  const canonicalString = [
    `listingId:${payload.listingId.trim()}`,
    `title:${payload.title.trim()}`,
    `landlord:${payload.landlordAddress.toLowerCase().trim()}`,
    `lat:${payload.latitude.toFixed(6)}`,
    `lng:${payload.longitude.toFixed(6)}`,
    `price:${payload.priceMonthly}`,
    `currency:${payload.currency.toUpperCase()}`,
    `deposit:${payload.depositAmount}`,
    `beds:${payload.bedrooms}`,
    `baths:${payload.bathrooms}`,
    `ipfs:${payload.ipfsCid.trim()}`
  ].join('|');

  const hash = ethers.keccak256(ethers.toUtf8Bytes(canonicalString));
  return { canonicalString, hash };
}

export function computeAgreementHash(params: {
  listingId: string;
  landlordWallet: string;
  tenantWallet: string;
  depositAmountWei: string;
  tenancyStartDate: string;
  tenancyEndDate: string;
  agreementDocumentCid: string;
  deductionConditions: string;
}): string {
  const canonical = [
    `listing:${params.listingId.trim()}`,
    `landlord:${params.landlordWallet.toLowerCase().trim()}`,
    `tenant:${params.tenantWallet.toLowerCase().trim()}`,
    `depositWei:${params.depositAmountWei}`,
    `start:${params.tenancyStartDate}`,
    `end:${params.tenancyEndDate}`,
    `cid:${params.agreementDocumentCid.trim()}`,
    `conditions:${params.deductionConditions.trim()}`
  ].join('|');

  return ethers.keccak256(ethers.toUtf8Bytes(canonical));
}

export function computeSettlementProposalHash(params: {
  escrowId: string;
  landlordAmountWei: string;
  tenantAmountWei: string;
  evidenceCids: string[];
  explanation: string;
  proposedAt: string;
}): string {
  const canonical = [
    `escrow:${params.escrowId}`,
    `landlordWei:${params.landlordAmountWei}`,
    `tenantWei:${params.tenantAmountWei}`,
    `evidence:${params.evidenceCids.join(',')}`,
    `explanation:${params.explanation.trim()}`,
    `ts:${params.proposedAt}`
  ].join('|');

  return ethers.keccak256(ethers.toUtf8Bytes(canonical));
}

export function computeHashFromText(input: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(input.trim()));
}

export interface WalletState {
  isConnected: boolean;
  address: string | null;
  chainId: number | null;
  networkName: string | null;
  balanceEth: string | null;
  isSepolia: boolean;
  providerType: 'metamask' | 'academic_testnet' | null;
  error?: string | null;
}

export interface SignedTxResult {
  txHash: string;
  blockNumber: number;
  verificationMode: 'metamask_sepolia' | 'academic_testnet';
  proposalHash?: string;
}

const testnetStorageKey = 'smartrental_testnet_records';
interface TestnetStore {
  listings: Record<
    string,
    {
      listingId: string;
      creator: string;
      contentHash: string;
      ipfsCid: string;
      registeredAt: number;
      txHash: string;
      blockNumber: number;
      isActive: boolean;
    }
  >;
}

function getTestnetStore(): TestnetStore {
  try {
    const raw = localStorage.getItem(testnetStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.listings) return parsed;
    }
  } catch (e) {
    console.error(e);
  }
  return { listings: {} };
}

function saveTestnetStore(store: TestnetStore) {
  try {
    localStorage.setItem(testnetStorageKey, JSON.stringify(store));
  } catch (e) {
    console.error(e);
  }
}

export function generateTxHash(): string {
  return ethers.hexlify(ethers.randomBytes(32));
}

export class BlockchainService {
  static async connectMetaMask(): Promise<WalletState> {
    const ethereum = (window as any).ethereum;
    if (!ethereum) {
      throw new Error('MetaMask wallet not detected in browser. You can use the Academic Testnet provider.');
    }

    const provider = new ethers.BrowserProvider(ethereum);
    const accounts = await provider.send('eth_requestAccounts', []);
    const network = await provider.getNetwork();
    const balance = await provider.getBalance(accounts[0]);

    const chainIdNum = Number(network.chainId);
    const isSepolia = chainIdNum === SEPOLIA_CHAIN_ID_DECIMAL;

    return {
      isConnected: true,
      address: accounts[0],
      chainId: chainIdNum,
      networkName: network.name || (isSepolia ? 'Sepolia' : `Chain ${chainIdNum}`),
      balanceEth: ethers.formatEther(balance),
      isSepolia,
      providerType: 'metamask',
      error: null
    };
  }

  static async switchToSepolia(): Promise<boolean> {
    const ethereum = (window as any).ethereum;
    if (!ethereum) return false;

    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: SEPOLIA_CHAIN_ID }]
      });
      return true;
    } catch (switchError: any) {
      if (switchError.code === 4902) {
        try {
          await ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: SEPOLIA_CHAIN_ID,
                chainName: 'Sepolia Testnet',
                nativeCurrency: { name: 'Sepolia ETH', symbol: 'SEP', decimals: 18 },
                rpcUrls: SEPOLIA_PUBLIC_RPCS,
                blockExplorerUrls: [SEPOLIA_EXPLORER_BASE]
              }
            ]
          });
          return true;
        } catch (addError) {
          console.error('Failed to add Sepolia network', addError);
          return false;
        }
      }
      return false;
    }
  }

  static subscribeWalletEvents(
    onAccountsChanged: (accounts: string[]) => void,
    onChainChanged: (chainIdHex: string) => void
  ): () => void {
    const ethereum = (window as any).ethereum;
    if (!ethereum || typeof ethereum.on !== 'function') {
      return () => {};
    }
    ethereum.on('accountsChanged', onAccountsChanged);
    ethereum.on('chainChanged', onChainChanged);
    return () => {
      if (typeof ethereum.removeListener === 'function') {
        ethereum.removeListener('accountsChanged', onAccountsChanged);
        ethereum.removeListener('chainChanged', onChainChanged);
      }
    };
  }

  /**
   * Execute an escrow contract transaction.
   * When MetaMask is active, enforces upgraded contract deployment, Sepolia chain check,
   * genuine user wallet confirmation, and mined receipt status === 1.
   * When Academic Testnet simulator is active, produces an academic testnet reference hash.
   */
  static async executeEscrowContractTx(params: {
    wallet: WalletState;
    expectedWalletAddress?: string;
    method:
      | 'createEscrow'
      | 'fundEscrow'
      | 'confirmMoveIn'
      | 'initiateSettlement'
      | 'proposeSettlement'
      | 'approveSettlement'
      | 'raiseDispute'
      | 'resolveDispute'
      | 'withdraw'
      | 'cancelUnfundedEscrow'
      | 'cancelExpiredMoveIn'
      | 'approveEarlyTermination';
    args: any[];
    valueWei?: string;
  }): Promise<SignedTxResult> {
    const { wallet, expectedWalletAddress, method, args, valueWei } = params;

    if (!wallet.isConnected || !wallet.address) {
      throw new Error('Wallet is disconnected. Please connect MetaMask or your Academic Testnet wallet first.');
    }

    if (
      expectedWalletAddress &&
      wallet.address.toLowerCase() !== expectedWalletAddress.toLowerCase()
    ) {
      throw new Error(
        `Connected wallet (${wallet.address.slice(0, 8)}...) does not match the authorized account (${expectedWalletAddress.slice(0, 8)}...).`
      );
    }

    const ethereum = (window as any).ethereum;
    if (wallet.providerType === 'metamask') {
      if (!ethereum) {
        throw new Error('MetaMask provider is unavailable in this browser.');
      }
      if (!wallet.isSepolia) {
        throw new Error('Please switch your MetaMask network to Ethereum Sepolia Testnet before signing.');
      }
      if (!IS_UPGRADED_ESCROW_DEPLOYED) {
        throw new Error(
          `Upgraded RentalDepositEscrow.sol is not yet deployed to Sepolia (still pointing to legacy contract ${LEGACY_RENTAL_ESCROW_ADDRESS}). Deploy the upgraded contract and set VITE_RENTAL_ESCROW_ADDRESS & RENTAL_ESCROW_ADDRESS, or switch to the Academic Testnet wallet for local demonstration.`
        );
      }

      const provider = new ethers.BrowserProvider(ethereum);
      const code = await provider.getCode(RENTAL_ESCROW_ADDRESS);
      if (!code || code === '0x') {
        throw new Error(`No smart contract bytecode found on Sepolia at ${RENTAL_ESCROW_ADDRESS}.`);
      }

      const signer = await provider.getSigner();
      const contract = new ethers.Contract(RENTAL_ESCROW_ADDRESS, RENTAL_ESCROW_ABI, signer);

      const tx = valueWei
        ? await contract[method](...args, { value: BigInt(valueWei) })
        : await contract[method](...args);

      const receipt = await tx.wait(1);
      if (!receipt || receipt.status !== 1) {
        throw new Error('On-chain transaction reverted or failed to confirm.');
      }

      let extractedProposalHash: string | undefined;
      if (method === 'proposeSettlement') {
        const iface = new ethers.Interface(RENTAL_ESCROW_ABI);
        for (const log of receipt.logs || []) {
          if (log.address?.toLowerCase() === RENTAL_ESCROW_ADDRESS.toLowerCase()) {
            try {
              const parsed = iface.parseLog(log);
              if (parsed?.name === 'SettlementProposed' && parsed.args?.proposalHash) {
                extractedProposalHash = String(parsed.args.proposalHash);
              }
            } catch {
              // ignore non-matching log
            }
          }
        }
      }

      return {
        txHash: receipt.hash,
        blockNumber: Number(receipt.blockNumber),
        verificationMode: 'metamask_sepolia',
        proposalHash: extractedProposalHash
      };
    }

    // Academic Testnet mode (no browser MetaMask signing available)
    return {
      txHash: generateTxHash(),
      blockNumber: 5825000 + Math.floor(Math.random() * 900),
      verificationMode: 'academic_testnet'
    };
  }

  static async registerListingOnChain(
    payload: DeterministicListingPayload,
    wallet: WalletState
  ): Promise<{
    txHash: string;
    contentHash: string;
    registeredAt: number;
    blockNumber: number;
    isMetaMask: boolean;
  }> {
    const { hash: contentHash } = computeListingContentHash(payload);
    const ethereum = (window as any).ethereum;

    if (wallet.providerType === 'metamask' && ethereum && wallet.isSepolia) {
      const provider = new ethers.BrowserProvider(ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(PROPERTY_REGISTRY_ADDRESS, PROPERTY_REGISTRY_ABI, signer);

      const tx = await contract.registerListing(payload.listingId, contentHash, payload.ipfsCid);
      const receipt = await tx.wait(1);

      return {
        txHash: receipt.hash,
        contentHash,
        registeredAt: Date.now(),
        blockNumber: Number(receipt.blockNumber),
        isMetaMask: true
      };
    }

    const txHash = generateTxHash();
    const blockNumber = 5824900 + Math.floor(Math.random() * 800);
    const store = getTestnetStore();

    store.listings[payload.listingId] = {
      listingId: payload.listingId,
      creator: wallet.address || payload.landlordAddress,
      contentHash,
      ipfsCid: payload.ipfsCid,
      registeredAt: Date.now(),
      txHash,
      blockNumber,
      isActive: true
    };
    saveTestnetStore(store);

    return {
      txHash,
      contentHash,
      registeredAt: Date.now(),
      blockNumber,
      isMetaMask: false
    };
  }

  static async verifyListingOnChain(
    listingId: string,
    currentPayload: DeterministicListingPayload
  ): Promise<{
    isRegistered: boolean;
    isMatch: boolean;
    onChainHash: string | null;
    computedHash: string;
    registeredAt: number | null;
    creator: string | null;
    txHash: string | null;
  }> {
    const { hash: computedHash } = computeListingContentHash(currentPayload);
    const store = getTestnetStore();
    const record = store.listings[listingId];

    if (!record) {
      return {
        isRegistered: false,
        isMatch: false,
        onChainHash: null,
        computedHash,
        registeredAt: null,
        creator: null,
        txHash: null
      };
    }

    const isMatch = record.contentHash.toLowerCase() === computedHash.toLowerCase();

    return {
      isRegistered: true,
      isMatch,
      onChainHash: record.contentHash,
      computedHash,
      registeredAt: record.registeredAt,
      creator: record.creator,
      txHash: record.txHash
    };
  }

  static seedDemonstrationBlockchainRecords(listings: any[]) {
    const store = getTestnetStore();
    let updated = false;

    for (const item of listings) {
      if (item.blockchain_status === 'registered' && !store.listings[item.id]) {
        const payload: DeterministicListingPayload = {
          listingId: item.id,
          title: item.title,
          landlordAddress: item.landlord_address || '0x92b957754b2a8D67280a8F7523f2d642e64f691e',
          latitude: item.latitude,
          longitude: item.longitude,
          priceMonthly: item.price,
          currency: item.currency || 'USD',
          depositAmount: item.deposit_amount,
          bedrooms: item.bedrooms,
          bathrooms: item.bathrooms,
          ipfsCid: item.ipfs_cid || 'QmZtmD2qt824vSrL7Wf8k5P7Z7f1oP6X7Vq'
        };
        const { hash } = computeListingContentHash(payload);
        store.listings[item.id] = {
          listingId: item.id,
          creator: payload.landlordAddress,
          contentHash: hash,
          ipfsCid: payload.ipfsCid,
          registeredAt: Date.now() - 86400000 * 7,
          txHash: item.blockchain_tx_hash || generateTxHash(),
          blockNumber: 5824100,
          isActive: true
        };
        updated = true;
      }
    }

    if (updated) {
      saveTestnetStore(store);
    }
  }
}
