import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTokenSchema } from "@shared/schema";

const PINATA_GATEWAY = "https://lime-bitter-aardwolf-863.mypinata.cloud";
const PINATA_JWT = process.env.PINATA_JWT;

/**
 * Delete old token registry pins from Pinata to keep only the latest version
 */
async function deleteOldTokenRegistries() {
  if (!PINATA_JWT) {
    return;
  }

  try {
    // Query for all pins with the token registry name
    const response = await fetch(
      "https://api.pinata.cloud/data/pinList?metadata.name=pfork-token-registry&pageLimit=100",
      {
        headers: {
          Authorization: `Bearer ${PINATA_JWT}`,
        },
      }
    );

    if (!response.ok) {
      return; // No pins found, that's fine
    }

    const result = await response.json() as any;
    if (!result.rows || result.rows.length === 0) {
      return;
    }

    // Delete all old pins (we'll create a new one right after)
    for (const pin of result.rows) {
      try {
        await fetch(`https://api.pinata.cloud/pinning/unpin/${pin.ipfs_pin_hash}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${PINATA_JWT}`,
          },
        });
      } catch (error) {
        // Continue if one fails
        console.error(`Failed to delete old pin ${pin.ipfs_pin_hash}:`, error);
      }
    }

    console.log(`Cleaned up ${result.rows.length} old token registry pins`);
  } catch (error) {
    console.error("Error deleting old token registries:", error);
  }
}

/**
 * Save tokens registry to Pinata IPFS
 */
async function saveTokensToPinata(tokens: any[]) {
  if (!PINATA_JWT) {
    console.warn("PINATA_JWT not configured, skipping IPFS save");
    return null;
  }

  try {
    // Delete old pins first to keep only the latest version
    await deleteOldTokenRegistries();

    const registry = {
      version: "1.0",
      timestamp: new Date().toISOString(),
      network: "NEO X Mainnet",
      tokens: tokens.map(t => ({
        id: t.id,
        address: t.address,
        name: t.name,
        symbol: t.symbol,
        verified: t.verified,
      })),
      count: tokens.length,
    };

    const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${PINATA_JWT}`,
      },
      body: JSON.stringify({
        pinataContent: registry,
        pinataMetadata: {
          name: "pfork-token-registry",
          keyvalues: {
            network: "NEO X Mainnet",
            version: "1.0",
          },
        },
      }),
    });

    if (!response.ok) {
      console.error("Failed to pin to Pinata:", await response.text());
      return null;
    }

    const result = await response.json() as any;
    console.log("Token registry updated on IPFS:", result.IpfsHash);
    return result.IpfsHash;
  } catch (error) {
    console.error("Error saving to Pinata:", error);
    return null;
  }
}

/**
 * Load tokens from latest Pinata IPFS registry
 */
async function loadTokensFromPinata() {
  if (!PINATA_JWT) {
    console.log("PINATA_JWT not configured, skipping IPFS load");
    return;
  }

  try {
    // Query Pinata API for files with metadata name "pfork-token-registry"
    const response = await fetch(
      "https://api.pinata.cloud/data/pinList?metadata.name=pfork-token-registry&pageLimit=1&pageOffset=0",
      {
        headers: {
          Authorization: `Bearer ${PINATA_JWT}`,
        },
      }
    );

    if (!response.ok) {
      console.log("No pinned token registry found on Pinata");
      return;
    }

    const result = await response.json() as any;
    if (!result.rows || result.rows.length === 0) {
      console.log("No token registry files found on Pinata");
      return;
    }

    // Get the most recent pin
    const latestPin = result.rows[0];
    const ipfsHash = latestPin.ipfs_pin_hash;

    // Load the JSON from IPFS gateway
    const registryResponse = await fetch(`${PINATA_GATEWAY}/ipfs/${ipfsHash}`);
    if (!registryResponse.ok) {
      console.error("Failed to fetch token registry from IPFS");
      return;
    }

    const registry = await registryResponse.json() as any;
    if (registry.tokens && Array.isArray(registry.tokens)) {
      await storage.loadTokensFromRegistry(registry.tokens);
      console.log(`Loaded ${registry.tokens.length} tokens from IPFS`);
    }
  } catch (error) {
    console.error("Error loading tokens from Pinata:", error);
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Load tokens from IPFS on startup
  await loadTokensFromPinata();

  // Token management routes
  app.get("/api/tokens", async (req, res) => {
    try {
      const tokens = await storage.getTokens();
      res.json(tokens);
    } catch (error) {
      console.error("Error fetching tokens:", error);
      res.status(500).json({ error: "Failed to fetch tokens" });
    }
  });

  app.post("/api/tokens", async (req, res) => {
    try {
      const tokenData = insertTokenSchema.parse(req.body);
      const token = await storage.saveToken(tokenData);
      
      // Auto-save to Pinata after adding token
      const allTokens = await storage.getTokens();
      const ipfsHash = await saveTokensToPinata(allTokens);
      if (ipfsHash) {
        console.log("Token registry saved to IPFS:", ipfsHash);
      }
      
      res.json(token);
    } catch (error: any) {
      console.error("Error saving token:", error);
      res.status(400).json({ error: error.message || "Failed to save token" });
    }
  });

  app.delete("/api/tokens/:id", async (req, res) => {
    try {
      await storage.deleteToken(req.params.id);
      
      // Auto-save to Pinata after deleting token
      const allTokens = await storage.getTokens();
      const ipfsHash = await saveTokensToPinata(allTokens);
      if (ipfsHash) {
        console.log("Token registry saved to IPFS:", ipfsHash);
      }
      
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error deleting token:", error);
      res.status(400).json({ error: error.message || "Failed to delete token" });
    }
  });

  // Export tokens as JSON for IPFS pinning (public, auditable registry)
  app.get("/api/tokens/export/json", async (req, res) => {
    try {
      const tokens = await storage.getTokens();
      const registry = {
        version: "1.0",
        timestamp: new Date().toISOString(),
        network: "NEO X Mainnet",
        tokens: tokens.map(t => ({
          id: t.id,
          address: t.address,
          name: t.name,
          symbol: t.symbol,
          verified: t.verified,
        })),
        count: tokens.length,
      };
      
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", 'attachment; filename="pfork-token-registry.json"');
      res.json(registry);
    } catch (error) {
      console.error("Error exporting tokens:", error);
      res.status(500).json({ error: "Failed to export tokens" });
    }
  });

  // Load tokens from Pinata IPFS by hash
  app.post("/api/tokens/load-from-ipfs", async (req, res) => {
    try {
      const { ipfsHash } = req.body;
      if (!ipfsHash) {
        return res.status(400).json({ error: "IPFS hash required" });
      }

      const response = await fetch(`${PINATA_GATEWAY}/ipfs/${ipfsHash}`);
      if (!response.ok) {
        return res.status(400).json({ error: "Failed to fetch from IPFS" });
      }

      const registry = await response.json();
      res.json(registry);
    } catch (error) {
      console.error("Error loading from IPFS:", error);
      res.status(500).json({ error: "Failed to load from IPFS" });
    }
  });

  // Download contract ABI
  app.get("/api/contract-abi", (req, res) => {
    try {
      const DEX_ABI_JSON = [
        {
          "inputs": [],
          "stateMutability": "nonpayable",
          "type": "constructor"
        },
        {
          "inputs": [
            {
              "internalType": "address",
              "name": "target",
              "type": "address"
            }
          ],
          "name": "AddressEmptyCode",
          "type": "error"
        },
        {
          "inputs": [
            {
              "internalType": "uint256",
              "name": "_id",
              "type": "uint256"
            }
          ],
          "name": "cancelOrder",
          "outputs": [],
          "stateMutability": "nonpayable",
          "type": "function"
        },
        {
          "inputs": [
            {
              "internalType": "address",
              "name": "token",
              "type": "address"
            },
            {
              "internalType": "uint256",
              "name": "amount",
              "type": "uint256"
            }
          ],
          "name": "deposit",
          "outputs": [],
          "stateMutability": "payable",
          "type": "function"
        },
        {
          "inputs": [
            {
              "internalType": "address",
              "name": "token",
              "type": "address"
            },
            {
              "internalType": "uint256",
              "name": "amount",
              "type": "uint256"
            }
          ],
          "name": "withdraw",
          "outputs": [],
          "stateMutability": "nonpayable",
          "type": "function"
        },
        {
          "inputs": [
            {
              "internalType": "address",
              "name": "tokenGet",
              "type": "address"
            },
            {
              "internalType": "uint256",
              "name": "amountGet",
              "type": "uint256"
            },
            {
              "internalType": "address",
              "name": "tokenGive",
              "type": "address"
            },
            {
              "internalType": "uint256",
              "name": "amountGive",
              "type": "uint256"
            }
          ],
          "name": "makeOrder",
          "outputs": [
            {
              "internalType": "uint256",
              "name": "",
              "type": "uint256"
            }
          ],
          "stateMutability": "nonpayable",
          "type": "function"
        },
        {
          "inputs": [
            {
              "internalType": "uint256",
              "name": "_id",
              "type": "uint256"
            },
            {
              "internalType": "uint256",
              "name": "amount",
              "type": "uint256"
            }
          ],
          "name": "fillOrder",
          "outputs": [],
          "stateMutability": "nonpayable",
          "type": "function"
        },
        {
          "inputs": [
            {
              "internalType": "address",
              "name": "account",
              "type": "address"
            },
            {
              "internalType": "address",
              "name": "token",
              "type": "address"
            }
          ],
          "name": "balanceOf",
          "outputs": [
            {
              "internalType": "uint256",
              "name": "",
              "type": "uint256"
            }
          ],
          "stateMutability": "view",
          "type": "function"
        }
      ];

      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", 'attachment; filename="PforkDex-ABI.json"');
      res.json(DEX_ABI_JSON);
    } catch (error) {
      console.error("Error downloading ABI:", error);
      res.status(500).json({ error: "Failed to download ABI" });
    }
  });

  // Download contract source code (Solidity)
  app.get("/api/contract-source", (req, res) => {
    try {
      // Read the Solidity file from the smart contracts directory
      const fs = require('fs');
      const path = require('path');
      const filePath = path.join(__dirname, '..', 'smart-contracts', 'contracts', 'PforkDex.sol');
      
      const solidityCode = fs.readFileSync(filePath, 'utf8');
      
      res.setHeader("Content-Type", "text/plain");
      res.setHeader("Content-Disposition", 'attachment; filename="PforkDex.sol"');
      res.send(solidityCode);
    } catch (error) {
      console.error("Error downloading source code:", error);
      res.status(500).json({ error: "Failed to download source code" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
