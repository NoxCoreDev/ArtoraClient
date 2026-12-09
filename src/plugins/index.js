import { createPluginHost } from "./host.js";
import { installMenu } from "./menu.js";
import { installTools } from "./tools.js";
import { installGroup } from "./group.js";
import { installAntilink } from "./antilink.js";
import { loadMenuImage } from "./menu-image.js";

/**
 * Branche tous les plugins sur un ArtoraBot.
 * Options : adminIds, prefix ('.'), botName ('ARTORA MD'), owner,
 * menuImage (base64 déjà chargé) — utiliser loadMenuImage() pour l'obtenir.
 */
export function installPlugins(bot, { adminIds = [], prefix = ".", botName = "ARTORA MD", owner, menuImage = null } = {}) {
  const host = createPluginHost(bot, { adminIds, prefix });
  host.bot = bot;
  installMenu(host, { botName, owner, menuImage });
  installTools(host, { botName });
  installGroup(host);
  installAntilink(host);
  bot.on("message", (u) => host.run(u).catch((e) => bot.emit("error", e)));
  return host;
}

export { loadMenuImage };
