# PforkDex - Decentralized Exchange Platform

## Overview

PforkDex is a high-performance decentralized exchange (DEX) built on the NEO X blockchain. It features an on-chain order book system with UUPS upgradeability, native GAS and PFORK token trading, and advanced trading features including private orders (RFQ), order expiry, and fee discounts for PFORK token holders.

The platform consists of:
- **Smart Contracts**: Upgradeable DEX contract deployed on NEO X Mainnet
- **Frontend Application**: React-based trading interface with Web3 integration
- **Backend Services**: Express.js server with PostgreSQL database for off-chain data

**Contract Address**: `0x62Cf7e56D5AA77002995F4f8037bCa649988cE62`  
**PFORK Token**: `0x216490C8E6b33b4d8A2390dADcf9f433E30da60F`  
**Network**: NEO X Mainnet (Chain ID: 47763)

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (November 23, 2025)

**Wallet Connection Flow Improvements**:
- Removed automatic auto-connection on app load - now requires explicit user action
- Improved MetaMask detection on mobile with proper device type checking
- On mobile: MetaMask opens via deeplinks (metamask.app.link/dapp/) for easier access
- Disconnect now properly severs the connection - reconnecting requires user approval again
- Added WalletConnect as fallback option with mobile support
- Fixed issue where disconnecting didn't prevent automatic re-connection

**Orderbook UI Improvements**:
- Updated "Your Orders" section to display both open and filled orders (previously only showed open orders)
- Added "Status" column with visual badges: "FILLED" (blue) and "OPEN" (green)
- Implemented visual distinction for filled orders:
  - Reduced opacity (40%) for entire row
  - Line-through styling on ID, price, and amount
  - Disabled cancel button with tooltip "Cannot cancel filled order"
- Main orderbook (bids/asks) now shows filled orders with same visual treatment
- Console logging enhanced to show order counts: total, open, and filled

## System Architecture

### Smart Contract Design

**Upgradeability Pattern**: UUPS (Universal Upgradeable Proxy Standard)
- Separates logic contract from state storage via proxy pattern
- Allows contract upgrades without changing the deployed address
- Owner-controlled upgrade mechanism with access control
- State preservation across upgrades

**Order Book Structure**:
- On-chain limit order book with maker/taker model
- Support for both native GAS and ERC20 tokens
- Order features: expiry timestamps, private orders (RFQ), partial fills
- Fee system with basis points (0-100%) and PFORK token discounts

**Security Measures**:
- ReentrancyGuard for deposit/withdraw operations
- Access control for administrative functions (owner-only)
- Token verification whitelist system
- Balance checks before order execution
- Known vulnerability: Fee-on-transfer tokens not properly handled (documented in MAINNET_FIXLIST.md)

**Token Management**:
- Native GAS represented as zero address (`0x0000...0000`)
- PFORK token auto-verified on deployment
- Admin-controlled token verification system
- Internal balance tracking per user per token

### Frontend Architecture

**Framework Stack**:
- React 18 with TypeScript
- Vite for build tooling and development
- Wouter for client-side routing
- TanStack Query for server state management

**Web3 Integration**:
- MetaMask wallet connection via ethers.js v6
- Multiple RPC endpoint support with anti-MEV option
- Network detection and automatic switching to NEO X
- Contract interaction through typed ABIs

**UI Components**:
- Radix UI primitives for accessibility
- Tailwind CSS with custom design system
- Shadcn/ui component library
- Custom fonts: Russo One (headings), Share Tech Mono (monospace), Inter (body)

**State Management**:
- Web3Context for wallet and contract state
- Custom hooks for DEX operations (deposits, withdrawals, orders)
- Real-time balance updates and order book polling

**Trading Interface**:
- Order book visualization with bid/ask spread showing both open and filled orders
- Visual distinction for filled orders (opacity, strikethrough, status badges)
- Chart integration using Recharts
- Token manager for adding/verifying tokens
- Trade history and order management with FILLED/OPEN status indicators

### Backend Architecture

**Server Framework**: Express.js
- Development mode with Vite middleware integration
- Production mode serving pre-built static assets
- JSON body parsing with raw buffer preservation
- Request/response logging middleware

**Database Layer**:
- PostgreSQL via Neon serverless driver
- Drizzle ORM for type-safe database queries
- Schema-first design with migrations
- Currently implements basic user schema (authentication placeholder)

**Session Management**:
- Session storage capability with connect-pg-simple
- Cookie-based session handling (currently unused)
- Prepared for future authentication requirements

### Build and Deployment

**Development Workflow**:
- Separate dev servers for client (Vite on port 5000) and API (Express)
- Hot module replacement for frontend development
- TypeScript compilation with strict mode
- Path aliases for clean imports (@/, @shared/, @assets/)

**Production Build**:
- Vite builds frontend to `dist/public`
- esbuild bundles server to `dist/index.js`
- ESM module format throughout
- Static asset serving from built frontend

**Smart Contract Testing**:
- Hardhat test environment with local network
- 90+ comprehensive test cases covering all functionality
- Security-focused adversarial tests
- Gas reporting and coverage tools

## External Dependencies

### Blockchain Infrastructure

**NEO X Network**:
- Multiple RPC endpoints (standard and anti-MEV)
- Mainnet-1, 2, 3 (standard execution)
- Mainnet-5 (anti-MEV with transaction ordering protection)
- Block explorer: xexplorer.neo.org

**Smart Contract Libraries**:
- OpenZeppelin Contracts Upgradeable v5.1.0
- UUPS proxy pattern implementation
- ReentrancyGuard, Ownable, Initializable utilities

### Frontend Services

**Web3 Providers**:
- MetaMask browser extension (primary wallet)
- ethers.js v6 for blockchain interaction
- JsonRpcProvider for read operations
- BrowserProvider for write operations

**UI Libraries**:
- Radix UI (accordion, dialog, dropdown, select, tabs, toast, etc.)
- Lucide React for iconography
- Recharts for price charts and visualizations
- Embla Carousel for UI carousels
- Framer Motion removed (noted in package.json)

**Development Tools**:
- Vite plugins: React, runtime error overlay, Replit integrations
- TypeScript with strict type checking
- PostCSS with Tailwind CSS v4

### Backend Services

**Database**:
- Neon serverless PostgreSQL
- Connection via @neondatabase/serverless driver
- Drizzle Kit for migrations
- Schema defined in shared/schema.ts

**Build Tools**:
- esbuild for server bundling
- Platform: Node.js ESM
- External packages excluded from bundle

**Testing Infrastructure**:
- Hardhat with Nomicfoundation toolbox
- Chai for assertions
- Hardhat network helpers for time manipulation
- Coverage reporting capabilities

### Known Issues and Limitations

**Critical Security Issues** (from MAINNET_FIXLIST.md):
1. Fee-on-transfer token vulnerability - contract doesn't verify actual received amounts
2. Token verification bypass - makeOrder only checks getToken, not giveToken

**Testing Coverage**:
- Smart contract: 90+ unit tests, 20+ adversarial tests
- Frontend: Integration tests documented but not implemented
- E2E testing: User acceptance test scenarios defined in UAT_GUIDE.md

**Database Usage**:
- PostgreSQL configured but minimally utilized
- Current schema only includes placeholder user table
- No active data persistence for orders or trades (all on-chain)