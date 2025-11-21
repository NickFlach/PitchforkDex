import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTokenSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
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
      res.json(token);
    } catch (error: any) {
      console.error("Error saving token:", error);
      res.status(400).json({ error: error.message || "Failed to save token" });
    }
  });

  app.delete("/api/tokens/:id", async (req, res) => {
    try {
      await storage.deleteToken(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting token:", error);
      res.status(500).json({ error: "Failed to delete token" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
