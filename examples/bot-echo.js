// Bot officiel en interrogation longue (getUpdates). Aucun serveur public requis.
// Lancer : ARTORA_BOT_TOKEN=<jeton> node examples/bot-echo.js
import { ArtoraBot } from "../src/index.js";

const bot = new ArtoraBot({ token: process.env.ARTORA_BOT_TOKEN });

bot.command("ping", (u) => bot.reply(u, "pong 🏓"));
bot.command("aide", (u) => bot.reply(u, "Commandes : /ping, /aide"));

bot.on("member_joined", (u) =>
  bot.sendMessage(u.chat.id, `Bienvenue ${u.user.display_name} !`),
);
bot.on("error", (e) => console.error("[bot]", e.message));

await bot.setMyCommands([
  { command: "ping", description: "Tester le bot" },
  { command: "aide", description: "Afficher l'aide" },
]);

const me = await bot.getMe();
console.log("Connecté en tant que", me.username ?? me);
await bot.start();
