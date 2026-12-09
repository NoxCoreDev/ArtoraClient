// Hôte de plugins : commandes préfixées, écouteurs de messages, admins, catégories.
const ADMIN_CACHE_MS = 60_000;

export function createPluginHost(bot, { adminIds = [], prefix = "." } = {}) {
  const admins = new Set(adminIds);
  const commands = new Map();   // nom ou alias -> entrée
  const listeners = [];
  const roleCache = new Map();
  const cfg = { prefix };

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
    const messageId = update.message?.id;
    return {
      bot,
      update,
      args,
      q: args.join(" "),
      text: update.message?.text ?? "",
      chatId,
      sender,
      isGroup,
      messageId,
      replyTo: update.message?.reply_to ?? null,
      prefix: cfg.prefix,
      isOwner: admins.has(sender.id),
      mentioned: update.message?.mentions?.[0] ?? null,
      reply: (text, extra = {}) => bot.reply(update, text, extra),
      say: (text, extra = {}) => bot.sendMessage(chatId, text, extra),
      async isAdmin() {
        if (admins.has(sender.id)) return true;
        return isGroup ? isGroupAdmin(chatId, sender.id) : false;
      },
    };
  }

  /** host.command({ name, aliases, desc, category, group, admin }, handler) */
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
    const p = cfg.prefix;

    if (p && text.startsWith(p)) {
      const [head, ...args] = text.slice(p.length).trim().split(/\s+/);
      const entry = commands.get((head ?? "").split("@")[0].toLowerCase());
      if (entry) {
        const ctx = buildContext(update, args.filter(Boolean));
        if (entry.group && !ctx.isGroup) return ctx.reply("Cette commande fonctionne uniquement dans un groupe.");
        if (entry.admin && !(await ctx.isAdmin())) return ctx.reply("Commande réservée aux admins.");
        return entry.handler(ctx);
      }
    }

    for (const fn of listeners) await fn(buildContext(update, []));
  }

  /** Entrées uniques, groupées par catégorie (ordre d'enregistrement). */
  function categories() {
    const byCat = new Map();
    for (const e of new Set(commands.values())) {
      const cat = e.category ?? "Autres";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(e);
    }
    return byCat;
  }

  return { command, onMessage, run, isGroupAdmin, commands, categories, cfg };
}
