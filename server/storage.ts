import { type User, type InsertUser, type Token, type InsertToken } from "@shared/schema";
import { randomUUID } from "crypto";

/**
 * Public, Auditable Token Storage
 * 
 * This storage layer maintains token metadata in-memory and provides export
 * capabilities for IPFS pinning. All token data is public and can be:
 * - Exported as JSON for IPFS pinning
 * - Verified against on-chain registry
 * - Audited via immutable IPFS hashes
 * 
 * No private database - designed for decentralized, trustless token management.
 * 
 * Core tokens (PFORK, GAS) are permanently hardcoded and cannot be deleted.
 */

const CORE_TOKEN_ADDRESSES = new Set([
  "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", // PFORK
  "0x0000000000000000000000000000000000000000", // GAS (native)
]);

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  saveToken(token: InsertToken): Promise<Token>;
  getTokens(): Promise<Token[]>;
  deleteToken(id: string): Promise<void>;
  loadTokensFromRegistry(tokens: any[]): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private tokens: Map<string, Token>;
  private coreTokens: Token[] = [
    { id: "pfork", name: "Pitchforks", symbol: "PFORK", address: "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F", verified: true },
    { id: "gas", name: "Neo Gas", symbol: "GAS", address: "0x0000000000000000000000000000000000000000", verified: true },
  ];

  constructor() {
    this.users = new Map();
    this.tokens = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async saveToken(token: InsertToken): Promise<Token> {
    const id = randomUUID();
    const newToken: Token = { ...token, id, verified: token.verified ?? false };
    this.tokens.set(id, newToken);
    return newToken;
  }

  async getTokens(): Promise<Token[]> {
    // Always include core tokens first, then custom tokens
    const customTokens = Array.from(this.tokens.values());
    return [...this.coreTokens, ...customTokens];
  }

  async deleteToken(id: string): Promise<void> {
    // Prevent deletion of core tokens
    if (id === "pfork" || id === "gas") {
      throw new Error("Cannot delete core tokens (PFORK, GAS)");
    }
    this.tokens.delete(id);
  }

  async loadTokensFromRegistry(tokens: any[]): Promise<void> {
    // Load tokens from IPFS registry, excluding core tokens
    for (const token of tokens) {
      // Skip core tokens
      if (token.address === "0x216490C8E6b33b4d8A2390dADcf9f433E30da60F" || 
          token.address === "0x0000000000000000000000000000000000000000") {
        continue;
      }
      
      // Check if token already exists
      const existingToken = Array.from(this.tokens.values()).find(
        t => t.address.toLowerCase() === token.address.toLowerCase()
      );
      if (!existingToken) {
        const id = randomUUID();
        const newToken: Token = {
          id,
          name: token.name,
          symbol: token.symbol,
          address: token.address,
          verified: token.verified ?? false,
        };
        this.tokens.set(id, newToken);
      }
    }
  }
}

export const storage = new MemStorage();
