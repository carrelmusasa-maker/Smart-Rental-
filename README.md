# ImbaTrust: Decoupled Blockchain Architecture for Fraud-Resistant Property Listing and Rental-Deposit Escrow

An academic property-technology web platform designed to eliminate rental listing fraud, prevent deposit misappropriation, and provide interactive geospatial amenity discovery.

---

## 1. System Architecture Overview

ImbaTrust decouples storage, computation, and trust into three distinct layers:

1. **Relational Database (PostgreSQL)**:
   - Houses structured listing data, user profiles, precise and approximate coordinates, and rental applications.
   - Provides low-latency querying, spatial bounding-box indexing, and multi-attribute search.

2. **Decentralized Content Storage (IPFS)**:
   - Off-chain storage of high-resolution property photography, architectural drawings, and deeds registry certificates.
   - Files are addressed by content hash (CIDs), preventing high gas costs while guaranteeing media provenance.

3. **Smart Contracts (Ethereum Sepolia Testnet)**:
   - `PropertyRegistry.sol`: Anchors a deterministic Keccak-256 hash of the canonical listing fields (`listingId`, `title`, `landlord`, `lat`, `lng`, `price`, `deposit`, `bedrooms`, `bathrooms`, `ipfsCID`). Clients can cryptographically detect if off-chain prices or coordinates have been altered.
   - `RentalDepositEscrow.sol`: Holds testnet rental deposits in a finite-state escrow contract (`AwaitingFunding` → `Funded` → `ReleasePending` → `Released`), releasing funds to the landlord only upon dual confirmation after physical property inspection.

---

## 2. Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Leaflet (interactive OpenStreetMap maps), Ethers.js v6.
- **Backend**: Node.js & Express (supporting Django REST Framework REST endpoints in `/api`).
- **Database**: PostgreSQL schema mirroring in-memory persistent store.
- **Blockchain**: Solidity 0.8.20 smart contracts, Hardhat, Ethereum Sepolia testnet.
- **Geospatial & Routing**: Haversine great-circle calculation, OSRM OpenStreetMap road driving router, and Nominatim geocoder.

---

## 3. Getting Started & Installation

### Prerequisites
- Node.js 20+
- npm or yarn
- MetaMask browser extension (optional; built-in academic testnet profiles are provided)

### Setup
```bash
# Clone the repository
git clone https://github.com/your-username/imbatrust.git
cd imbatrust

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env

# Run full-stack dev server
npm run dev
```

The application runs on `http://localhost:3000`.

---

## 4. Smart Contracts & Deployment

Contracts are located in `/contracts`:
- `PropertyRegistry.sol`
- `RentalDepositEscrow.sol`

### Sepolia Testnet Deployments:
- **PropertyRegistry**: `0x4990d0915E589a19c6e3bE175b9f715F7Ac19d1E`
- **RentalDepositEscrow**: `0x8b32A26A2066Ecf5c0b7593c6A2B379857905187`
- Explorer: [Sepolia Etherscan](https://sepolia.etherscan.io)

### Compile with Hardhat:
```bash
npx hardhat compile
```

---

## 5. Web3 Wallet & Demonstration Mode

ImbaTrust supports two wallet connection paths:
1. **MetaMask**: Connect directly to Ethereum Sepolia. The app checks network ID (`11155111`) and provides a one-click button to add/switch to Sepolia.
2. **Instant Academic Testnet Profiles**: Instant pre-funded accounts for Tenant, Landlord, and Arbitrator to test the complete escrow lifecycle without requiring external faucet tokens.

---

## 6. Geospatial Features & Distance Methodology

- **Straight-Line Distance**: Computed client-side using the Haversine great-circle formula:
  $$d = 2R \arcsin\left(\sqrt{\sin^2(\Delta\varphi/2) + \cos\varphi_1\cos\varphi_2\sin^2(\Delta\lambda/2)}\right)$$
- **Road Driving Distance & Travel Time**: Evaluated via OSRM street network routing with honest distinction between straight-line flight and road driving.
- **Amenity Radius Discovery**: Configurable radius (500m, 1km, 3km, 5km, 10km) covering universities, schools, supermarkets, healthcare, and transport across Harare and Bulawayo.

---

## 7. Statutory & Academic Disclaimers

1. **Academic System**: ImbaTrust is an academic implementation using Ethereum Sepolia testnet tokens with zero real-world monetary value.
2. **Title Deeds Boundary**: In Zimbabwe, statutory ownership is established exclusively through the Registrar of Deeds under the **Deeds Registries Act [Chapter 20:05]**. ImbaTrust provides cryptographic tamper detection of submitted listing terms and prevents deposit theft; it does not replace formal conveyancing.
