import { createPluginHost } from "./host.js";
import { installMenu } from "./menu.js";
import { installTools } from "./tools.js";
import { installGroup } from "./group.js";
import { installAntilink } from "./antilink.js";
import { loadMenuImage } from "./menu-image.js";
import { CHANNEL_URL, MENU_IMAGE_URL } from "./config.js";

/**
 * Installs every plugin on an ArtoraBot.
 * Options: adminIds, prefix ("."), botName ("ARTORA MD"), owner, menuImage (base64),
 * footer (true = add the channel link to every reply).
 */
export function installPlugins(bot, { adminIds = [], prefix = ".", botName = "ARTORA MD", owner = "ARTORA", menuImage = null, footer = true } = {}) {
  const host = createPluginHost(bot, { adminIds, prefix, footer });
  host.bot = bot;
  installMenu(host, { botName, owner, menuImage });
  installTools(host, { botName });
  installGroup(host);
  installAntilink(host);
  bot.on("message", (u) => host.run(u).catch((e) => bot.emit("error", e)));
  return host;
}

export { loadMenuImage, CHANNEL_URL, MENU_IMAGE_URL };
