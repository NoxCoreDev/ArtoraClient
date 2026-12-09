// Bot complet ARTORA (bot officiel) : plugins général, groupe, anti-lien, fun.
// Lancer : ARTORA_BOT_TOKEN=<jeton> ARTORA_ADMIN_IDS=<uuid1,uuid2> npm run bot:complet
import { ArtoraBot, ArtoraApiError, installPlugins } from "../src/index.js";

const token = process.env.ARTORA_BOT_TOKEN;
if (!token) {
  console.error("ARTORA_BOT_TOKEN manquant");
  process.exit(1);
}

const adminIds = (process.env.ARTORA_ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const bot = new ArtoraBot({ token });
const host = installPlugins(bot, { adminIds });

bot.on("error", (e) => {
  if (e instanceof ArtoraApiError) console.error(`[API ${e.code}] ${e.method} : ${e.description}`);
  else console.error("[bot]", e.message);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    console.log(`${sig} reçu, arrêt du bot.`);
    bot.stop();
    process.exit(0);
  });
}

await bot.setMyCommands(
  [...host.commands.values()]
    .filter((e, i, arr) => arr.indexOf(e) === i)
    .map((e) => ({ command: e.name, description: (e.desc ?? e.name).slice(0, 100) })),
);

const me = await bot.getMe();
console.log(`Bot démarré : ${me.username ?? me.display_name ?? "(sans nom)"}`);
await bot.start();
