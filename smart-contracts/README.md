# Smart Contract Deployment Guide for NEO X

## Overview
The `PforkDex.sol` contract is a high-performance, upgradeable Order Book exchange designed for the NEO X sidechain. It uses the OpenZeppelin UUPS (Universal Upgradeable Proxy Standard) pattern to ensure the contract logic can be updated without moving user funds or changing the contract address.

## Architecture
- **PforkDex.sol**: The logic contract. It handles order placement, cancellation, and matching.
- **Proxy**: The contract users actually interact with. It holds the state (balances, orders) and delegates logic to `PforkDex.sol`.
- **Anti-MEV**: The order matching logic relies on atomic execution and balance checks. For NEO X, the fast block times reduce the window for front-running compared to Ethereum Mainnet.

## Prerequisites
1. **Node.js** & **NPM** installed.
2. **Hardhat** installed (`npm install --save-dev hardhat`).
3. **OpenZeppelin Upgrades Plugin** (`npm install --save-dev @openzeppelin/hardhat-upgrades`).
4. **NEO X Private Key** (with GAS for deployment).

## Deployment Steps

### 1. Install Dependencies
Run this in your `smart-contracts` folder (you may need to initialize a hardhat project first):
```bash
npm install @openzeppelin/contracts @openzeppelin/contracts-upgradeable
```

### 2. Hardhat Configuration
Ensure your `hardhat.config.js` is configured for NEO X:

```javascript
require("@nomicfoundation/hardhat-toolbox");
require("@openzeppelin/hardhat-upgrades");

module.exports = {
  solidity: "0.8.20",
  networks: {
    neox: {
      url: "https://mainnet-5.rpc.banelabs.org",
      chainId: 47763, // Verify ChainID for NEO X Mainnet
      accounts: ["YOUR_PRIVATE_KEY"]
    }
  }
};
```

### 3. Deployment Script
Create `scripts/deploy.js`:

```javascript
const { ethers, upgrades } = require("hardhat");

async function main() {
  const PforkDex = await ethers.getContractFactory("PforkDex");
  
  // Parameters: FeeAccount, FeePercent (100 = 1%), PforkTokenAddress
  const dex = await upgrades.deployProxy(PforkDex, [
    "YOUR_FEE_WALLET_ADDRESS", 
    10, // 0.1% Fee
    "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F" // PFORK Token
  ], { initializer: 'initialize', kind: 'uups' });

  await dex.waitForDeployment();
  console.log("PforkDex deployed to:", await dex.getAddress());
}

main();
```

### 4. Deploy
```bash
npx hardhat run scripts/deploy.js --network neox
```

## Upgrading the Contract
To upgrade the logic later (e.g., to add advanced order types):

1. Modify `PforkDex.sol` (keep storage layout compatible!).
2. Create `scripts/upgrade.js`:

```javascript
async function main() {
  const PforkDexV2 = await ethers.getContractFactory("PforkDexV2");
  const dex = await upgrades.upgradeProxy("PROXY_ADDRESS", PforkDexV2);
  console.log("PforkDex upgraded");
}
```

## Verification
After deployment, verify your contract on the NEO X Explorer to allow users to read the code directly.
