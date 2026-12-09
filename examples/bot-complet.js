// ARTORA MD — bot officiel complet (préfixe par défaut ".").
// Lancer : ARTORA_BOT_TOKEN=<jeton> [ARTORA_ADMIN_IDS=<id1,id2>] npm run bot:complet
// Options : ARTORA_PREFIX (défaut "."), ARTORA_MENU_IMAGE_URL, ARTORA_MENU_IMAGE (chemin local)
import { ArtoraBot, ArtoraApiError, installPlugins, loadMenuImage } from "../src/index.js";

const token = process.env.ARTORA_BOT_TOKEN;
if (!token) {
  console.error("ARTORA_BOT_TOKEN manquant");
  process.exit(1);
}

const adminIds = (process.env.ARTORA_ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const prefix = process.env.ARTORA_PREFIX ?? ".";
const menuImage = await loadMenuImage({
  url: process.env.ARTORA_MENU_IMAGE_URL ?? "https://files.catbox.moe/pcl6bp.jpg",
  localPath: process.env.ARTORA_MENU_IMAGE ?? "assets/artora-md.jpg",
});
if (!menuImage) console.warn("Image du menu indisponible : menu en texte.");

const bot = new ArtoraBot({ token });
const host = installPlugins(bot, {
  adminIds,
  prefix,
  botName: "ARTORA MD",
  owner: process.env.ARTORA_OWNER_NAME ?? "ARTORA",
  menuImage,
});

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

// Liste des commandes affichée dans l'application (sans préfixe)
const seen = new Set();
const commandList = [];
for (const e of host.commands.values()) {
  if (seen.has(e)) continue;
  seen.add(e);
  commandList.push({ command: e.name, description: (e.desc ?? e.name).slice(0, 100) });
}
await bot.setMyCommands(commandList.slice(0, 50));

const me = await bot.getMe();
console.log(`ARTORA MD démarré (${me.username ?? me.display_name ?? "sans nom"}), préfixe "${prefix}", ${commandList.length} commandes.`);
await bot.start();
