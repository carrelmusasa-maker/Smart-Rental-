import React, { useState, useEffect } from 'react';
import { Navbar, UserRole, getHomeViewForRole } from './components/Navbar';
import { LoginView, AuthSession, DEMO_PROFILES } from './views/LoginView';
import { LandingView } from './views/LandingView';
import { PropertySearchView } from './views/PropertySearchView';
import { PropertyDetailView } from './views/PropertyDetailView';
import { EscrowDashboardView, CreateEscrowFormPayload } from './views/EscrowDashboardView';
import { TenantDashboardView } from './views/TenantDashboardView';
import { LandlordDashboardView } from './views/LandlordDashboardView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { ArchitectureView } from './views/ArchitectureView';
import { WalletConnectModal } from './components/WalletConnectModal';
import { CreateListingWizardModal } from './components/CreateListingWizardModal';
import { RentalApplicationModal } from './components/RentalApplicationModal';
import { PropertyComparisonModal } from './components/PropertyComparisonModal';
import { EscrowAction } from './components/EscrowCard';
import {
  PropertyListing,
  EscrowAgreement,
  RentalApplication,
  ListingStatus
} from './types/property';
import { SEED_LISTINGS, SEED_ESCROWS, SEED_APPLICATIONS } from './data/seedListings';
import {
  WalletState,
  BlockchainService,
  PLATFORM_ADMIN_WALLET,
  PROPERTY_REGISTRY_ADDRESS,
  SEPOLIA_CHAIN_ID_DECIMAL,
  SEPOLIA_EXPLORER_BASE,
  usdToIllustrativeWeiString,
  computeAgreementHash,
  computeHashFromText
} from './services/blockchain';
import { AuthTokenContext, buildAuthHeaders } from './context/AuthContext';
import { CheckCircle2, ShieldCheck, AlertCircle, Info } from 'lucide-react';

const ALLOWED_VIEWS_BY_ROLE: Record<UserRole, string[]> = {
  tenant: ['landing', 'search', 'details', 'escrow', 'dashboard-tenant', 'architecture'],
  landlord: ['dashboard-landlord', 'escrow', 'search', 'details', 'architecture'],
  admin: ['dashboard-admin', 'escrow', 'search', 'details', 'architecture']
};

export default function App() {
  // Authentication & Role State (starts on LoginView when null)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<string>('landing');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);

  // Data Store State
  const [properties, setProperties] = useState<PropertyListing[]>(SEED_LISTINGS);
  const [escrows, setEscrows] = useState<EscrowAgreement[]>(SEED_ESCROWS);
  const [applications, setApplications] = useState<RentalApplication[]>(SEED_APPLICATIONS);

  // Wallet State
  const [wallet, setWallet] = useState<WalletState>({
    isConnected: true,
    address: DEMO_PROFILES.tenant.walletAddress,
    chainId: SEPOLIA_CHAIN_ID_DECIMAL,
    networkName: 'Sepolia (Academic Testnet)',
    balanceEth: DEMO_PROFILES.tenant.walletBalanceEth,
    isSepolia: true,
    providerType: 'academic_testnet',
    error: null
  });

  // Modals & Trays
  const [showWalletModal, setShowWalletModal] = useState<boolean>(false);
  const [showCreateListingModal, setShowCreateListingModal] = useState<boolean>(false);
  const [showApplicationModal, setShowApplicationModal] = useState<boolean>(false);
  const [showComparisonModal, setShowComparisonModal] = useState<boolean>(false);
  const [editingListing, setEditingListing] = useState<PropertyListing | null>(null);

  // Tenant-only Favorites & Comparison
  const [favoritedIds, setFavoritedIds] = useState<string[]>(['IT-HRE-2026-001']);
  const [comparingIds, setComparingIds] = useState<string[]>([]);
  const [searchFilters, setSearchFilters] = useState<any>(undefined);

  // Toast Banner
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'info' | 'error';
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchScopedEscrows = (tokenOverride?: string | null) => {
    const activeToken = tokenOverride ?? authToken;
    if (!activeToken) return;
    fetch('/api/escrows', { headers: buildAuthHeaders(activeToken) })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.data)) {
          setEscrows(data.data);
        }
      })
      .catch((err) => console.log('Using local seed escrows', err));
  };

  const fetchApplicationsList = (tokenOverride?: string | null) => {
    const activeToken = tokenOverride ?? authToken;
    if (!activeToken) return;
    fetch('/api/applications', { headers: buildAuthHeaders(activeToken) })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.data)) {
          setApplications(data.data);
        }
      })
      .catch((err) => console.log('Using local seed applications', err));
  };

  const rebindWalletSession = async (nextAddress: string | null) => {
    if (!authToken || !nextAddress) return;
    try {
      const res = await fetch('/api/auth/wallet', {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ walletAddress: nextAddress })
      });
      const json = await res.json();
      if (res.ok && json?.data?.token) {
        setAuthToken(json.data.token);
        fetchScopedEscrows(json.data.token);
        fetchApplicationsList(json.data.token);
      }
    } catch (err) {
      console.error('Failed to sync wallet session', err);
    }
  };

  // Seed blockchain demonstration state & hydrate public listings on startup
  useEffect(() => {
    BlockchainService.seedDemonstrationBlockchainRecords(SEED_LISTINGS);

    fetch('/api/properties')
      .then((res) => res.json())
      .then((data) => {
        if (data.data && data.data.length > 0) {
          setProperties(data.data);
        }
      })
      .catch((err) => console.log('Using in-memory seed listings', err));
  }, []);

  // Subscribe to MetaMask account & network switch events when MetaMask is active
  useEffect(() => {
    if (wallet.providerType !== 'metamask') return;

    const unsubscribe = BlockchainService.subscribeWalletEvents(
      async (accounts) => {
        if (!accounts || accounts.length === 0) {
          setWallet((prev) => ({
            ...prev,
            isConnected: false,
            address: null,
            error: 'MetaMask wallet disconnected.'
          }));
          showToast('MetaMask wallet disconnected.', 'info');
          return;
        }
        try {
          const updated = await BlockchainService.connectMetaMask();
          setWallet(updated);
          if (authSession && updated.address) {
            await rebindWalletSession(updated.address);
          }
          showToast(`MetaMask account switched to ${updated.address?.slice(0, 8)}...`, 'info');
        } catch (err) {
          console.error(err);
        }
      },
      async () => {
        try {
          const updated = await BlockchainService.connectMetaMask();
          setWallet(updated);
          if (!updated.isSepolia) {
            showToast('Wrong network detected. Please switch MetaMask to Sepolia Testnet.', 'error');
          } else {
            showToast('MetaMask network switched to Sepolia Testnet.', 'success');
          }
        } catch (err) {
          console.error(err);
        }
      }
    );

    return unsubscribe;
  }, [wallet.providerType, authToken, authSession]);

  const syncWalletForSession = (session: AuthSession) => {
    setWallet((prev) => {
      if (prev.providerType === 'metamask' && prev.isConnected) {
        return prev;
      }
      return {
        isConnected: true,
        address: session.walletAddress,
        chainId: SEPOLIA_CHAIN_ID_DECIMAL,
        networkName: 'Sepolia (Academic Testnet)',
        balanceEth: session.walletBalanceEth,
        isSepolia: true,
        providerType: 'academic_testnet',
        error: null
      };
    });
  };

  const resetTransientOverlays = () => {
    setShowWalletModal(false);
    setShowCreateListingModal(false);
    setShowApplicationModal(false);
    setShowComparisonModal(false);
    setEditingListing(null);
    setSelectedPropertyId(null);
    setSearchFilters(undefined);
  };

  const establishAuthenticatedSession = async (session: AuthSession, walletAddressOverride?: string | null) => {
    const activeWalletAddress =
      wallet.providerType === 'metamask' && wallet.isConnected && wallet.address
        ? wallet.address
        : walletAddressOverride || session.walletAddress;

    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: session.role,
        name: session.name,
        email: session.email,
        walletAddress: activeWalletAddress
      })
    });
    const json = await res.json();
    if (!res.ok || !json?.data?.token) {
      throw new Error(json?.error || 'Failed to authenticate session with backend.');
    }
    const token = json.data.token as string;
    setAuthToken(token);
    fetchScopedEscrows(token);
    fetchApplicationsList(token);
    return token;
  };

  // Auth Handlers
  const handleLogin = async (session: AuthSession) => {
    resetTransientOverlays();
    try {
      await establishAuthenticatedSession(session);
      setAuthSession(session);
      syncWalletForSession(session);
      const homeView = getHomeViewForRole(session.role);
      setActiveView(homeView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        `Signed in as ${session.role === 'admin' ? 'Administrator' : session.role === 'landlord' ? 'Landlord' : 'Tenant'} (${session.name})`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Unable to establish authenticated session', 'error');
    }
  };

  const handleRoleChange = async (newRole: UserRole) => {
    const profile = DEMO_PROFILES[newRole];
    resetTransientOverlays();
    try {
      await establishAuthenticatedSession(profile, profile.walletAddress);
      setAuthSession(profile);
      syncWalletForSession(profile);
      const homeView = getHomeViewForRole(newRole);
      setActiveView(homeView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        `Switched to ${newRole === 'admin' ? 'Administrator Console' : newRole === 'landlord' ? 'Landlord Dashboard' : 'Tenant Home'}`,
        'info'
      );
    } catch (err: any) {
      showToast(err?.message || 'Unable to switch role session', 'error');
    }
  };

  const handleLogout = () => {
    resetTransientOverlays();
    setAuthToken(null);
    setAuthSession(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Render Login Page when unauthenticated
  if (!authSession) {
    return <LoginView onLogin={handleLogin} />;
  }

  const currentRole = authSession.role;

  // Strict Role-Scoped Navigation Guard
  const handleNavigate = (view: string) => {
    const allowed = ALLOWED_VIEWS_BY_ROLE[currentRole];
    if (!allowed.includes(view)) {
      const fallback = getHomeViewForRole(currentRole);
      setActiveView(fallback);
      showToast('This section is restricted to another user role.', 'error');
      return;
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProperty = (id: string) => {
    setSelectedPropertyId(id);
    setActiveView('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToSearch = (filters?: any) => {
    setSearchFilters(filters);
    handleNavigate('search');
  };

  // Tenant-Only Actions
  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentRole !== 'tenant') {
      showToast('Saving favorite properties is restricted to Tenant accounts.', 'error');
      return;
    }
    if (favoritedIds.includes(id)) {
      setFavoritedIds(favoritedIds.filter((item) => item !== id));
      showToast('Property removed from favorites', 'info');
    } else {
      setFavoritedIds([...favoritedIds, id]);
      showToast('Property added to saved shortlist', 'success');
    }
  };

  const handleToggleCompare = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentRole !== 'tenant') {
      showToast('Property comparison is restricted to Tenant accounts.', 'error');
      return;
    }
    if (comparingIds.includes(id)) {
      setComparingIds(comparingIds.filter((item) => item !== id));
    } else {
      if (comparingIds.length >= 4) {
        showToast('Maximum 4 properties can be compared simultaneously', 'info');
        return;
      }
      setComparingIds([...comparingIds, id]);
      showToast('Property added to comparison tray', 'success');
    }
  };

  const handleSubmitApplication = async (appData: any) => {
    if (currentRole !== 'tenant') {
      const msg = 'Only Tenant accounts can submit rental applications.';
      showToast(msg, 'error');
      throw new Error(msg);
    }
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(appData)
    });

    if (res.ok) {
      const result = await res.json();
      setApplications((prev) => [result.data, ...prev]);
      showToast('Rental application submitted to landlord', 'success');
    } else {
      const errData = await res.json().catch(() => ({}));
      const msg = errData.error || 'Failed to submit rental application';
      showToast(msg, 'error');
      throw new Error(msg);
    }
  };

  // (Escrow agreements are initialized exclusively by verified Landlords after application review)

  // Landlord-Only Actions
  const handleOpenCreateListing = (listingToEdit: PropertyListing | null = null) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can create or edit property listings.', 'error');
      return;
    }
    setEditingListing(listingToEdit);
    setShowCreateListingModal(true);
  };

  const generateNextListingId = (city: string) => {
    const year = new Date().getFullYear();
    const prefix = (city || 'HRE').substring(0, 3).toUpperCase();
    let seq = properties.length + 1;
    let candidate = `IT-${prefix}-${year}-${String(seq).padStart(3, '0')}`;
    while (properties.some((p) => p.id === candidate)) {
      seq += 1;
      candidate = `IT-${prefix}-${year}-${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  };

  const handleSaveListing = async (listingData: any, registerOnChain: boolean) => {
    if (currentRole !== 'landlord') {
      const msg = 'Only Landlords can publish or modify property listings.';
      showToast(msg, 'error');
      throw new Error(msg);
    }
    const isEdit = Boolean(listingData.id);
    const targetListingId = listingData.id || generateNextListingId(listingData.city || 'HRE');

    try {
      let finalData = {
        ...listingData,
        id: targetListingId,
        landlord_name: listingData.landlord_name || authSession.name,
        landlord_email: listingData.landlord_email || authSession.email,
        landlord_address: wallet.address || listingData.landlord_address || authSession.walletAddress
      };

      if (registerOnChain) {
        const chainResult = await BlockchainService.registerListingOnChain(
          {
            listingId: targetListingId,
            title: listingData.title,
            landlordAddress: finalData.landlord_address,
            latitude: listingData.latitude,
            longitude: listingData.longitude,
            priceMonthly: listingData.price,
            currency: listingData.currency || 'USD',
            depositAmount: listingData.deposit_amount,
            bedrooms: listingData.bedrooms,
            bathrooms: listingData.bathrooms,
            ipfsCid: listingData.ipfs_cid
          },
          wallet
        );

        finalData.blockchain_status = 'registered';
        finalData.blockchain_tx_hash = chainResult.txHash;
        finalData.on_chain_content_hash = chainResult.contentHash;
        finalData.blockchain_registered_at = new Date(chainResult.registeredAt).toISOString();
      }

      const method = isEdit ? 'PUT' : 'POST';
      const url = isEdit ? `/api/properties/${targetListingId}` : '/api/properties';

      const res = await fetch(url, {
        method,
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(finalData)
      });

      if (res.ok) {
        const result = await res.json();
        if (isEdit) {
          setProperties((prev) => prev.map((p) => (p.id === targetListingId ? result.data : p)));
          showToast(
            registerOnChain ? 'Property updated & re-anchored on Sepolia' : 'Property updated successfully',
            'success'
          );
        } else {
          setProperties((prev) => [result.data, ...prev]);
          showToast(
            registerOnChain
              ? 'Property listing created & anchored on Sepolia testnet'
              : 'Property draft saved',
            'success'
          );
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        const msg = errData.error || 'Failed to save listing';
        showToast(msg, 'error');
        throw new Error(msg);
      }
    } catch (err: any) {
      console.error(err);
      const msg = err?.shortMessage || err?.message || 'Failed to save listing';
      showToast(msg, 'error');
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleAnchorPropertyOnChain = async (property: PropertyListing) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can anchor listings on-chain.', 'error');
      return;
    }
    try {
      const chainResult = await BlockchainService.registerListingOnChain(
        {
          listingId: property.id,
          title: property.title,
          landlordAddress: wallet.address || property.landlord_address,
          latitude: property.latitude,
          longitude: property.longitude,
          priceMonthly: property.price,
          currency: property.currency,
          depositAmount: property.deposit_amount,
          bedrooms: property.bedrooms,
          bathrooms: property.bathrooms,
          ipfsCid: property.ipfs_cid
        },
        wallet
      );

      const res = await fetch(`/api/properties/${property.id}`, {
        method: 'PUT',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          blockchain_status: 'registered',
          blockchain_tx_hash: chainResult.txHash,
          on_chain_content_hash: chainResult.contentHash,
          blockchain_registered_at: new Date(chainResult.registeredAt).toISOString()
        })
      });

      if (res.ok) {
        const result = await res.json();
        setProperties((prev) => prev.map((p) => (p.id === property.id ? result.data : p)));
        showToast(`Keccak-256 hash anchored for ${property.id}`, 'success');
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to anchor listing hash on-chain', 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast(err?.shortMessage || err?.message || 'Failed to anchor listing hash on-chain', 'error');
    }
  };

  const handleApproveApplication = async (applicationId: string) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can approve tenant applications.', 'error');
      return;
    }
    try {
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: 'PUT',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status: 'approved',
          actorAddress: wallet.address || authSession.walletAddress
        })
      });
      if (res.ok) {
        const result = await res.json();
        setApplications((prev) => prev.map((a) => (a.id === applicationId ? result.data : a)));
        showToast('Application approved for smart-contract deposit escrow', 'success');
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to approve application', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to approve application', 'error');
    }
  };

  const handleRejectApplication = async (applicationId: string) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can decline tenant applications.', 'error');
      return;
    }
    try {
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: 'PUT',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status: 'rejected',
          actorAddress: wallet.address || authSession.walletAddress
        })
      });
      if (res.ok) {
        const result = await res.json();
        setApplications((prev) => prev.map((a) => (a.id === applicationId ? result.data : a)));
        showToast('Application declined', 'info');
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to decline application', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to decline application', 'error');
    }
  };

  const generateNextEscrowId = () => {
    const year = new Date().getFullYear();
    let seq = escrows.length + 1;
    let candidate = `ESC-${year}-${String(seq).padStart(3, '0')}`;
    while (escrows.some((e) => e.id === candidate)) {
      seq += 1;
      candidate = `ESC-${year}-${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  };

  const handleCreateEscrowFromApplication = async (application: RentalApplication) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can initialize escrow terms from an application.', 'error');
      return;
    }
    const property = properties.find((p) => p.id === application.listing_id);
    if (!property) {
      showToast('Listing not found for application', 'error');
      return;
    }

    const fallbackStart = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const startDate = application.proposed_move_in || fallbackStart;
    const startObj = new Date(startDate);
    const validStart = Number.isNaN(startObj.getTime()) ? new Date(Date.now() + 86400000) : startObj;
    const normalizedStart = validStart.toISOString().slice(0, 10);
    const endDate = new Date(validStart.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const moveInDeadline = new Date(validStart.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const actorAddress = wallet.address || authSession.walletAddress;
    const depositWei = usdToIllustrativeWeiString(property.deposit_amount);
    const tenantWallet = application.applicant_wallet || DEMO_PROFILES.tenant.walletAddress;
    const escrowId = generateNextEscrowId();
    const deductionConditions =
      'Security deposit remains locked for the full tenancy. Deductions at move-out require itemized evidence and mutual approval or administrator arbitration.';
    const agreementHash = computeAgreementHash({
      listingId: property.id,
      landlordWallet: actorAddress,
      tenantWallet,
      depositAmountWei: depositWei,
      tenancyStartDate: normalizedStart,
      tenancyEndDate: endDate,
      agreementDocumentCid: property.ipfs_cid,
      deductionConditions
    });

    try {
      const tx = await BlockchainService.executeEscrowContractTx({
        wallet,
        expectedWalletAddress: actorAddress,
        method: 'createEscrow',
        args: [
          escrowId,
          property.id,
          tenantWallet,
          PLATFORM_ADMIN_WALLET,
          BigInt(depositWei),
          Math.floor(new Date(`${startDate}T00:00:00Z`).getTime() / 1000),
          Math.floor(new Date(`${endDate}T23:59:59Z`).getTime() / 1000),
          Math.floor(new Date(`${moveInDeadline}T23:59:59Z`).getTime() / 1000),
          agreementHash,
          property.ipfs_cid
        ]
      });

      const res = await fetch('/api/escrows', {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          escrow_id: escrowId,
          actorAddress,
          listing_id: property.id,
          tenant_name: application.applicant_name,
          tenant_wallet: tenantWallet,
          tenant_email: application.applicant_email,
          tenancy_start_date: normalizedStart,
          tenancy_end_date: endDate,
          move_in_deadline: moveInDeadline,
          deduction_conditions: deductionConditions,
          deposit_amount_usd: property.deposit_amount,
          deposit_amount_wei: depositWei,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        })
      });

      const escrowResult = await res.json();
      if (!res.ok) {
        showToast(escrowResult.error || 'Failed to initialize escrow terms', 'error');
        return;
      }
      setEscrows((prev) => [escrowResult.data, ...prev]);

      const appRes = await fetch(`/api/applications/${application.id}`, {
        method: 'PUT',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status: 'escrow_initiated',
          actorAddress
        })
      });
      if (appRes.ok) {
        const updatedApp = await appRes.json();
        setApplications((prev) => prev.map((a) => (a.id === application.id ? updatedApp.data : a)));
      }

      showToast(`Security deposit escrow ${escrowResult.data.id} initialized for ${application.applicant_name}`, 'success');
    } catch (err: any) {
      console.error(err);
      showToast(err?.shortMessage || err?.message || 'Failed to initialize escrow terms', 'error');
    }
  };

  const handleCreateEscrowByLandlord = async (payload: CreateEscrowFormPayload) => {
    if (currentRole !== 'landlord') {
      showToast('Only Landlords can create new escrow terms.', 'error');
      return;
    }
    const actorAddress = wallet.address || authSession.walletAddress;
    const depositWei = usdToIllustrativeWeiString(payload.property.deposit_amount);
    const tenantWallet = payload.tenantWallet || DEMO_PROFILES.tenant.walletAddress;
    const escrowId = generateNextEscrowId();
    const startObj = new Date(payload.tenancyStartDate);
    const moveInDeadline = Number.isNaN(startObj.getTime())
      ? '2026-06-07'
      : new Date(startObj.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const agreementHash = computeAgreementHash({
      listingId: payload.property.id,
      landlordWallet: actorAddress,
      tenantWallet,
      depositAmountWei: depositWei,
      tenancyStartDate: payload.tenancyStartDate,
      tenancyEndDate: payload.tenancyEndDate,
      agreementDocumentCid: payload.property.ipfs_cid,
      deductionConditions: payload.deductionConditions
    });

    try {
      const tx = await BlockchainService.executeEscrowContractTx({
        wallet,
        expectedWalletAddress: actorAddress,
        method: 'createEscrow',
        args: [
          escrowId,
          payload.property.id,
          tenantWallet,
          PLATFORM_ADMIN_WALLET,
          BigInt(depositWei),
          Math.floor(new Date(`${payload.tenancyStartDate}T00:00:00Z`).getTime() / 1000),
          Math.floor(new Date(`${payload.tenancyEndDate}T23:59:59Z`).getTime() / 1000),
          Math.floor(new Date(`${moveInDeadline}T23:59:59Z`).getTime() / 1000),
          agreementHash,
          payload.property.ipfs_cid
        ]
      });

      const res = await fetch('/api/escrows', {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          escrow_id: escrowId,
          actorAddress,
          listing_id: payload.property.id,
          tenant_name: payload.tenantName || 'Verified Tenant',
          tenant_wallet: tenantWallet,
          tenant_email: payload.tenantEmail || DEMO_PROFILES.tenant.email,
          tenancy_start_date: payload.tenancyStartDate,
          tenancy_end_date: payload.tenancyEndDate,
          move_in_deadline: moveInDeadline,
          deduction_conditions: payload.deductionConditions,
          deposit_amount_usd: payload.property.deposit_amount,
          deposit_amount_wei: depositWei,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        })
      });

      const result = await res.json();
      if (res.ok) {
        setEscrows((prev) => [result.data, ...prev]);
        showToast(`Escrow agreement ${result.data.id} created (Awaiting Tenant Funding)`, 'success');
      } else {
        const msg = result.error || 'Failed to create escrow agreement';
        showToast(msg, 'error');
        throw new Error(msg);
      }
    } catch (err: any) {
      console.error(err);
      const msg = err?.shortMessage || err?.message || 'Failed to create escrow agreement';
      showToast(msg, 'error');
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  // Administrator-Only Moderation Action
  const handleModerateProperty = async (propertyId: string, status: ListingStatus) => {
    if (currentRole !== 'admin') {
      showToast('Only Administrators can moderate property listings.', 'error');
      return;
    }
    try {
      const res = await fetch(`/api/properties/${propertyId}/moderation`, {
        method: 'PUT',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status,
          actorAddress: wallet.address || authSession.walletAddress,
          reason: status === 'flagged' ? 'Flagged by Administrator for integrity review' : 'Restored by Administrator'
        })
      });

      if (res.ok) {
        const result = await res.json();
        setProperties((prev) => prev.map((p) => (p.id === propertyId ? result.data : p)));
        showToast(
          status === 'flagged'
            ? `Listing ${propertyId} flagged for integrity review`
            : `Listing ${propertyId} restored to active catalog`,
          status === 'flagged' ? 'info' : 'success'
        );
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to update listing moderation status', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to update listing moderation status', 'error');
    }
  };

  // Strict RBAC + Genuine Contract Execution Handler
  const handleEscrowAction = async (action: EscrowAction) => {
    const actorAddress = wallet.address || authSession.walletAddress;
    const { escrow } = action;

    const getExpectedWalletForCurrentRole = () => {
      if (currentRole === 'tenant') return escrow.tenant_wallet;
      if (currentRole === 'landlord') return escrow.landlord_wallet;
      return escrow.administrator_wallet;
    };

    try {
      let endpoint = '';
      let bodyPayload: Record<string, any> = {
        actorAddress
      };
      let toastSuccess = 'Escrow updated';

      if (action.type === 'fund') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: escrow.tenant_wallet,
          method: 'fundEscrow',
          args: [escrow.id],
          valueWei: escrow.deposit_amount_wei
        });
        endpoint = `/api/escrows/${escrow.id}/fund`;
        bodyPayload = {
          ...bodyPayload,
          amountWei: escrow.deposit_amount_wei,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Deposit locked in escrow ${escrow.id}`;
      } else if (action.type === 'confirm_move_in') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: 'confirmMoveIn',
          args: [escrow.id]
        });
        endpoint = `/api/escrows/${escrow.id}/move-in`;
        bodyPayload = {
          ...bodyPayload,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Move-in confirmation recorded on ${escrow.id}`;
      } else if (action.type === 'cancel') {
        const cancelMethod =
          escrow.state === 'FUNDED' ? 'cancelExpiredMoveIn' : 'cancelUnfundedEscrow';
        const cancelArgs =
          escrow.state === 'FUNDED' ? [escrow.id] : [escrow.id, action.reason];
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: cancelMethod,
          args: cancelArgs
        });
        endpoint = `/api/escrows/${escrow.id}/cancel`;
        bodyPayload = {
          ...bodyPayload,
          reason: action.reason,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Escrow ${escrow.id} cancelled`;
      } else if (action.type === 'early_termination') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: 'approveEarlyTermination',
          args: [escrow.id]
        });
        endpoint = `/api/escrows/${escrow.id}/early-termination`;
        bodyPayload = {
          ...bodyPayload,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Early termination consensus updated on ${escrow.id}`;
      } else if (action.type === 'inspection') {
        endpoint = `/api/escrows/${escrow.id}/inspection`;
        let txHash: string | undefined;
        let blockNumber: number | undefined;
        let verificationMode: 'metamask_sepolia' | 'academic_testnet' | undefined;
        if (action.initiateSettlement && escrow.state === 'ACTIVE_TENANCY') {
          const tx = await BlockchainService.executeEscrowContractTx({
            wallet,
            expectedWalletAddress: getExpectedWalletForCurrentRole(),
            method: 'initiateSettlement',
            args: [escrow.id]
          });
          txHash = tx.txHash;
          blockNumber = tx.blockNumber;
          verificationMode = tx.verificationMode;
        }
        bodyPayload = {
          ...bodyPayload,
          conditionSummary: action.conditionSummary,
          damageClaimedUsd: action.damageClaimedUsd,
          evidenceCids: action.evidenceCids,
          comment: action.comment,
          initiateSettlement: action.initiateSettlement,
          txHash,
          blockNumber,
          verificationMode
        };
        toastSuccess = action.initiateSettlement
          ? `Move-out inspection recorded and settlement initiated on ${escrow.id}`
          : `Move-out inspection saved on ${escrow.id}`;
      } else if (action.type === 'propose_settlement') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: 'proposeSettlement',
          args: [
            escrow.id,
            BigInt(action.landlordAmountWei),
            BigInt(action.tenantAmountWei),
            action.evidenceCids[0] || ''
          ]
        });
        endpoint = `/api/escrows/${escrow.id}/settlement`;
        bodyPayload = {
          ...bodyPayload,
          landlordAmountWei: action.landlordAmountWei,
          tenantAmountWei: action.tenantAmountWei,
          explanation: action.explanation,
          evidenceCids: action.evidenceCids,
          proposalHashOverride: tx.proposalHash,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Settlement split proposed for ${escrow.id}`;
      } else if (action.type === 'approve_settlement') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: 'approveSettlement',
          args: [escrow.id, action.proposalHash]
        });
        endpoint = `/api/escrows/${escrow.id}/approve-settlement`;
        bodyPayload = {
          ...bodyPayload,
          proposalHash: action.proposalHash,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Settlement approval signed on ${escrow.id}`;
      } else if (action.type === 'raise_dispute') {
        let txHash: string | undefined;
        let blockNumber: number | undefined;
        let verificationMode: 'metamask_sepolia' | 'academic_testnet' | undefined;
        if (escrow.state !== 'DISPUTED') {
          const tx = await BlockchainService.executeEscrowContractTx({
            wallet,
            expectedWalletAddress: getExpectedWalletForCurrentRole(),
            method: 'raiseDispute',
            args: [escrow.id, action.evidenceCids[0] || '']
          });
          txHash = tx.txHash;
          blockNumber = tx.blockNumber;
          verificationMode = tx.verificationMode;
        }
        endpoint = `/api/escrows/${escrow.id}/disputes`;
        bodyPayload = {
          ...bodyPayload,
          reason: action.reason,
          explanation: action.explanation,
          evidenceCids: action.evidenceCids,
          txHash,
          blockNumber,
          verificationMode
        };
        toastSuccess = `Escrow ${escrow.id} frozen under formal dispute`;
      } else if (action.type === 'resolve_dispute') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: escrow.administrator_wallet,
          method: 'resolveDispute',
          args: [
            escrow.id,
            BigInt(action.landlordAllocationWei),
            BigInt(action.tenantAllocationWei),
            computeHashFromText(action.decisionReason)
          ]
        });
        endpoint = `/api/escrows/${escrow.id}/resolve`;
        bodyPayload = {
          ...bodyPayload,
          landlordAllocationWei: action.landlordAllocationWei,
          tenantAllocationWei: action.tenantAllocationWei,
          decisionReason: action.decisionReason,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Arbitration ruling recorded for ${escrow.id}`;
      } else if (action.type === 'withdraw') {
        const tx = await BlockchainService.executeEscrowContractTx({
          wallet,
          expectedWalletAddress: getExpectedWalletForCurrentRole(),
          method: 'withdraw',
          args: [escrow.id]
        });
        endpoint = `/api/escrows/${escrow.id}/withdraw`;
        bodyPayload = {
          ...bodyPayload,
          txHash: tx.txHash,
          blockNumber: tx.blockNumber,
          verificationMode: tx.verificationMode
        };
        toastSuccess = `Authorized escrow payout withdrawn for ${escrow.id}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(bodyPayload)
      });

      const result = await res.json();
      if (res.ok && result.data) {
        setEscrows((prev) => prev.map((e) => (e.id === escrow.id ? result.data : e)));
        showToast(toastSuccess, 'success');
      } else {
        const errMsg = result.error || 'Escrow action rejected';
        showToast(errMsg, 'error');
        throw new Error(errMsg);
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err?.shortMessage || err?.message || 'Escrow transaction failed or was rejected';
      showToast(errMsg, 'error');
      throw err instanceof Error ? err : new Error(errMsg);
    }
  };

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);
  const comparedProperties = properties.filter((p) => comparingIds.includes(p.id));
  const savedPropertiesList = properties.filter((p) => favoritedIds.includes(p.id));

  return (
    <AuthTokenContext.Provider value={authToken}>
    <div className="min-h-screen flex flex-col bg-[#F8F7F2] text-[#202824] selection:bg-[#218C68]/20 selection:text-[#123B32]">
      {/* Toast Notification Banner */}
      {notification && (
        <div className="fixed top-20 right-6 z-50 bg-[#123B32] text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2.5 border border-[#218C68]/40 text-xs animate-in fade-in slide-in-from-top-2">
          {notification.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#D9A441] shrink-0" />}
          {notification.type === 'info' && <Info className="w-4 h-4 text-[#218C68] shrink-0" />}
          {notification.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />}
          <span className="font-medium">{notification.message}</span>
        </div>
      )}

      {/* Premium Role-Isolated Navigation Header */}
      <Navbar
        currentRole={currentRole}
        session={authSession}
        onRoleChange={handleRoleChange}
        onLogout={handleLogout}
        activeView={activeView}
        onNavigate={handleNavigate}
        wallet={wallet}
        onOpenWalletModal={() => setShowWalletModal(true)}
        onOpenCreateListing={() => handleOpenCreateListing(null)}
      />

      {/* Main Content Body */}
      <main className="flex-1">
        {activeView === 'landing' && currentRole === 'tenant' && (
          <LandingView
            featuredProperties={properties}
            onSelectProperty={handleSelectProperty}
            onNavigateToSearch={handleNavigateToSearch}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            favoritedIds={favoritedIds}
            comparingIds={comparingIds}
          />
        )}

        {activeView === 'search' && (
          <PropertySearchView
            properties={properties}
            currentRole={currentRole}
            onSelectProperty={handleSelectProperty}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            favoritedIds={favoritedIds}
            comparingIds={comparingIds}
            onOpenComparison={() => {
              if (currentRole === 'tenant') setShowComparisonModal(true);
            }}
            initialFilters={searchFilters}
          />
        )}

        {activeView === 'details' && selectedProperty && (
          <PropertyDetailView
            property={selectedProperty}
            currentRole={currentRole}
            currentWalletAddress={wallet.address || authSession.walletAddress}
            existingEscrow={escrows.find((e) => e.listing_id === selectedProperty.id)}
            onBack={() =>
              handleNavigate(
                currentRole === 'landlord'
                  ? 'dashboard-landlord'
                  : currentRole === 'admin'
                  ? 'dashboard-admin'
                  : 'search'
              )
            }
            onOpenApplication={() => {
              if (currentRole === 'tenant') setShowApplicationModal(true);
            }}
            onViewEscrows={() => handleNavigate('escrow')}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            onEditListing={(prop) => handleOpenCreateListing(prop)}
            onModerateProperty={handleModerateProperty}
            isFavorited={favoritedIds.includes(selectedProperty.id)}
            isComparing={comparingIds.includes(selectedProperty.id)}
          />
        )}

        {activeView === 'escrow' && (
          <EscrowDashboardView
            escrows={escrows}
            properties={properties}
            currentRole={currentRole}
            wallet={wallet}
            onEscrowAction={handleEscrowAction}
            onCreateEscrow={currentRole === 'landlord' ? handleCreateEscrowByLandlord : undefined}
          />
        )}

        {activeView === 'dashboard-tenant' && currentRole === 'tenant' && (
          <TenantDashboardView
            session={authSession}
            savedProperties={savedPropertiesList}
            applications={applications}
            escrows={escrows}
            wallet={wallet}
            onSelectProperty={handleSelectProperty}
            onNavigateToSearch={() => handleNavigate('search')}
            onEscrowAction={handleEscrowAction}
            onToggleFavorite={handleToggleFavorite}
          />
        )}

        {activeView === 'dashboard-landlord' && currentRole === 'landlord' && (
          <LandlordDashboardView
            session={authSession}
            properties={properties}
            applications={applications}
            escrows={escrows}
            wallet={wallet}
            onOpenCreateListing={() => handleOpenCreateListing(null)}
            onEditListing={(prop) => handleOpenCreateListing(prop)}
            onSelectProperty={handleSelectProperty}
            onApproveApplication={handleApproveApplication}
            onRejectApplication={handleRejectApplication}
            onCreateEscrowFromApplication={handleCreateEscrowFromApplication}
            onAnchorPropertyOnChain={handleAnchorPropertyOnChain}
            onEscrowAction={handleEscrowAction}
          />
        )}

        {activeView === 'dashboard-admin' && currentRole === 'admin' && (
          <AdminDashboardView
            properties={properties}
            escrows={escrows}
            wallet={wallet}
            onSelectProperty={handleSelectProperty}
            onModerateProperty={handleModerateProperty}
            onEscrowAction={handleEscrowAction}
          />
        )}

        {activeView === 'architecture' && <ArchitectureView />}
      </main>

      {/* Refined Footer */}
      <footer className="bg-white border-t border-[#E4E9E4] mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6 text-xs text-[#78817C]">
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 rounded-lg bg-[#123B32] flex items-center justify-center text-[#D9A441]">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-[#123B32] font-sans">Smart Rental</span>
            <span>·</span>
            <span>Decoupled Blockchain Real Estate Architecture & Deposit Escrow</span>
          </div>

          <div className="flex items-center gap-5 font-medium">
            <button
              type="button"
              onClick={() => handleNavigate('architecture')}
              className="hover:text-[#123B32] transition-colors"
            >
              Technical Specifications
            </button>
            <a
              href={`${SEPOLIA_EXPLORER_BASE}/address/${PROPERTY_REGISTRY_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#123B32] transition-colors"
            >
              Sepolia Contract Registry
            </a>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F8F7F2] border border-[#E4E9E4] text-[#123B32] font-semibold font-mono text-[11px]">
              Academic Demonstrator
            </span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {showWalletModal && (
        <WalletConnectModal
          wallet={wallet}
          currentRole={currentRole}
          onUpdateWallet={(nextWallet) => {
            setWallet(nextWallet);
            rebindWalletSession(nextWallet.address);
          }}
          onClose={() => setShowWalletModal(false)}
        />
      )}

      {showCreateListingModal && currentRole === 'landlord' && (
        <CreateListingWizardModal
          initialListing={editingListing}
          wallet={wallet}
          onClose={() => {
            setShowCreateListingModal(false);
            setEditingListing(null);
          }}
          onSaveListing={handleSaveListing}
        />
      )}

      {showApplicationModal && selectedProperty && currentRole === 'tenant' && (
        <RentalApplicationModal
          property={selectedProperty}
          session={authSession}
          onClose={() => setShowApplicationModal(false)}
          onSubmitApplication={handleSubmitApplication}
        />
      )}

      {showComparisonModal && currentRole === 'tenant' && (
        <PropertyComparisonModal
          properties={comparedProperties}
          onClose={() => setShowComparisonModal(false)}
          onRemoveProperty={(id) => setComparingIds(comparingIds.filter((item) => item !== id))}
        />
      )}
    </div>
    </AuthTokenContext.Provider>
  );
}
