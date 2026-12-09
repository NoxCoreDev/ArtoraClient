// Hôte de plugins : enregistre les commandes et les écouteurs de messages,
// applique les vérifications communes (groupe, admin) et génère le menu.
const ADMIN_CACHE_MS = 60_000;

export function createPluginHost(bot, { adminIds = [] } = {}) {
  const admins = new Set(adminIds);
  const commands = new Map();   // nom ou alias -> entrée
  const listeners = [];         // fonctions appelées à chaque message
  const roleCache = new Map();  // `${chatId}:${userId}` -> { isAdmin, at }

  async function isGroupAdmin(chatId, userId) {
    const key = `${chatId}:${userId}`;
    const hit = roleCache.get(key);
    if (hit && Date.now() - hit.at < ADMIN_CACHE_MS) return hit.isAdmin;
    let isAdmin = false;
    try {
      const members = await bot.getChatMembers(chatId);
      const m = members.find((x) => (x.user_id ?? x.id) === userId);
      isAdmin = !!m && (m.role === "admin" || m.is_admin === true || m.admin === true);
    } catch {
      isAdmin = false;
    }
    roleCache.set(key, { isAdmin, at: Date.now() });
    return isAdmin;
  }

  function buildContext(update, args) {
    const chatId = update.chat?.id;
    const sender = update.from ?? {};
    const isGroup = update.chat?.type === "group";
    const reply = (text, extra = {}) => bot.reply(update, text, extra);
    return {
      bot,
      update,
      args,
      text: update.message?.text ?? "",
      chatId,
      sender,
      isGroup,
      isOwner: admins.has(sender.id),
      mentioned: update.message?.mentions?.[0] ?? null,
      reply,
      say: (text, extra = {}) => bot.sendMessage(chatId, text, extra),
      async isAdmin() {
        if (admins.has(sender.id)) return true;
        return isGroup ? isGroupAdmin(chatId, sender.id) : false;
      },
    };
  }

  /**
   * host.command({ name, aliases, desc, category, group, admin }, handler)
   * group: commande réservée aux groupes ; admin: réservée aux admins du bot ou du groupe.
   */
  function command(opts, handler) {
    const names = [opts.name, ...(opts.aliases ?? [])].map((n) => n.toLowerCase());
    const entry = { ...opts, name: names[0], names, handler };
    for (const n of names) {
      if (commands.has(n)) throw new Error(`Commande en double : ${n}`);
      commands.set(n, entry);
    }
  }

  function onMessage(fn) {
    listeners.push(fn);
  }

  async function run(update) {
    if (update.type !== "message") return;
    const text = update.message?.text ?? "";

    if (text.startsWith("/")) {
      const [head, ...args] = text.slice(1).trim().split(/\s+/);
      const entry = commands.get(head.split("@")[0].toLowerCase());
      if (entry) {
        const ctx = buildContext(update, args);
        if (entry.group && !ctx.isGroup) return ctx.reply("Cette commande fonctionne uniquement dans un groupe.");
        if (entry.admin && !(await ctx.isAdmin())) return ctx.reply("Commande réservée aux admins.");
        return entry.handler(ctx);
      }
    }

    for (const fn of listeners) {
      const ctx = buildContext(update, []);
      await fn(ctx);
    }
  }

  function menu() {
    const byCat = new Map();
    for (const e of new Set(commands.values())) {
      const cat = e.category ?? "Autres";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(e);
    }
    const lines = ["📜 *Menu ARTORA Bot*"];
    for (const [cat, list] of byCat) {
      lines.push("", `*${cat}*`);
      for (const e of list) lines.push(`/${e.name}${e.desc ? ` — ${e.desc}` : ""}`);
    }
    return lines.join("\n");
  }

  return { command, onMessage, run, menu, isGroupAdmin, commands };
}
