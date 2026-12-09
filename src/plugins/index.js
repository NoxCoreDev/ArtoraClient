import { createPluginHost } from "./host.js";
import { installGeneral } from "./general.js";
import { installGroup } from "./group.js";
import { installAntilink } from "./antilink.js";

/** Branche tous les plugins sur un ArtoraBot et renvoie l'hôte. */
export function installPlugins(bot, { adminIds = [] } = {}) {
  const host = createPluginHost(bot, { adminIds });
  host.bot = bot;
  installGeneral(host);
  installGroup(host);
  installAntilink(host);
  bot.on("message", (u) => host.run(u).catch((e) => bot.emit("error", e)));
  return host;
}
