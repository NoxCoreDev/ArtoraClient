// ARTORA MD: full official bot (default prefix ".").
// Run: ARTORA_BOT_TOKEN=<token> [ARTORA_ADMIN_IDS=<id1,id2>] npm run bot:complet
// Options: ARTORA_PREFIX (default "."), ARTORA_MENU_IMAGE_URL, ARTORA_MENU_IMAGE (local path)
import { ArtoraBot, ArtoraApiError, installPlugins, loadMenuImage, MENU_IMAGE_URL } from "../src/index.js";

const token = process.env.ARTORA_BOT_TOKEN;
if (!token) {
  console.error("ARTORA_BOT_TOKEN is missing");
  process.exit(1);
}

const adminIds = (process.env.ARTORA_ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const prefix = process.env.ARTORA_PREFIX ?? ".";
const menuImage = await loadMenuImage({
  url: process.env.ARTORA_MENU_IMAGE_URL ?? MENU_IMAGE_URL,
  localPath: process.env.ARTORA_MENU_IMAGE ?? "assets/artora-md.jpg",
});
if (!menuImage) console.warn("Menu image unavailable: menus will be text only.");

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
    console.log(`${sig} received, stopping the bot.`);
    bot.stop();
    process.exit(0);
  });
}

// Command list shown in the app (without prefix)
const seen = new Set();
const commandList = [];
for (const e of host.commands.values()) {
  if (seen.has(e)) continue;
  seen.add(e);
  commandList.push({ command: e.name, description: (e.desc ?? e.name).slice(0, 100) });
}
await bot.setMyCommands(commandList.slice(0, 50));

const me = await bot.getMe();
console.log(`ARTORA MD started (${me.username ?? me.display_name ?? "unnamed"}), prefix "${prefix}", ${commandList.length} commands.`);
await bot.start();
