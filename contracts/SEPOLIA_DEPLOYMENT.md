# Sepolia Compilation, Testing & Deployment Guide (`RentalDepositEscrow.sol`)

The upgraded `contracts/RentalDepositEscrow.sol` (`pragma solidity ^0.8.20`) uses a new state machine (`AWAITING_FUNDING`, `FUNDED`, `ACTIVE_TENANCY`, `SETTLEMENT_PENDING`, `DISPUTED`, `SETTLED`, `RESOLVED`, `CANCELLED`) and pull-payment `withdraw()`.

**Important:** The previous Sepolia address `0x8b32A26A2066Ecf5c0b7593c6A2B379857905187` belongs to the legacy contract and does **not** implement the upgraded ABI. MetaMask Sepolia mode intentionally blocks transactions until the upgraded contract is deployed and its new address is configured.

## Option A — Foundry (`forge`)

```bash
# 1. Initialize Foundry test/build layout (if not yet initialized)
forge init --no-commit --force

# 2. Compile contract with Solidity 0.8.20+
forge build --contracts contracts

# 3. Deploy to Ethereum Sepolia Testnet (constructor takes no arguments)
# Set SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY in your shell or .env (never commit secrets)
forge create contracts/RentalDepositEscrow.sol:RentalDepositEscrow \
  --rpc-url "$SEPOLIA_RPC_URL" \
  --private-key "$DEPLOYER_PRIVATE_KEY" \
  --verify
```

## Option B — Hardhat

```bash
# 1. Install Hardhat & Toolbox in a dedicated tooling step
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox

# 2. Compile Solidity 0.8.20
npx hardhat compile

# 3. Run automated Solidity + backend tests
npm test

# 4. Deploy to Sepolia (constructor has 0 arguments)
npx hardhat run scripts/deploy-escrow.ts --network sepolia
```

## Post-Deployment Configuration

After deployment returns the new contract address:

1. Set both environment variables in your `.env` (or AI Studio Secrets):
   - `RENTAL_ESCROW_ADDRESS=<NEW_SEPOLIA_ADDRESS>`
   - `VITE_RENTAL_ESCROW_ADDRESS=<NEW_SEPOLIA_ADDRESS>`
2. Restart the server so the backend receipt verifier and frontend MetaMask signer both target the newly deployed contract.
