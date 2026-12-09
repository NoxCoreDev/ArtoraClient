// Bot officiel en webhook (Express). Nécessite une URL https publique.
// Lancer : ARTORA_BOT_TOKEN=<jeton> WEBHOOK_SECRET=<secret> PUBLIC_URL=https://... node examples/bot-webhook.js
import express from "express";
import { ArtoraBot } from "../src/index.js";

const bot = new ArtoraBot({ token: process.env.ARTORA_BOT_TOKEN });
bot.command("ping", (u) => bot.reply(u, "pong"));
bot.on("error", (e) => console.error("[bot]", e.message));

const secret = process.env.WEBHOOK_SECRET;
await bot.setWebhook(`${process.env.PUBLIC_URL}/artora`, { secret_token: secret });

const app = express();
app.use(express.json({ limit: "1mb" }));
app.post("/artora", (req, res) => {
  if (req.get("x-artora-bot-secret") !== secret) return res.sendStatus(401);
  res.sendStatus(200); // répondre vite, traiter ensuite
  bot.handleUpdate(req.body);
});
app.listen(process.env.PORT ?? 3000, () => console.log("Webhook prêt"));
