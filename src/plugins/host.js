// Plugin host: prefixed commands, message listeners, admin checks, categories.
// Every bot reply gets the channel footer (see config.js).
import { CHANNEL_FOOTER } from "./config.js";

const ADMIN_CACHE_MS = 60_000;
const withFooter = (text) => `${text}${CHANNEL_FOOTER}`;

export function createPluginHost(bot, { adminIds = [], prefix = ".", footer = true } = {}) {
  const admins = new Set(adminIds);
  const banned = new Set();     // users blocked from bot commands (owner only)
  const commands = new Map();   // name or alias -> entry
  const listeners = [];
  const roleCache = new Map();
  const cfg = { prefix, footer };
  const decorate = (text) => (cfg.footer ? withFooter(text) : text);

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
      reply: (text, extra = {}) => bot.reply(update, decorate(text), extra),
      say: (text, extra = {}) => bot.sendMessage(chatId, decorate(text), extra),
      photo: (base64, caption, extra = {}) => bot.sendPhoto(chatId, base64, { caption: decorate(caption), reply_to: messageId, ...extra }),
      decorate,
      async isAdmin() {
        if (admins.has(sender.id)) return true;
        return isGroup ? isGroupAdmin(chatId, sender.id) : false;
      },
    };
  }

  /** host.command({ name, aliases, desc, category, group, admin, owner }, handler) */
  function command(opts, handler) {
    const names = [opts.name, ...(opts.aliases ?? [])].map((n) => n.toLowerCase());
    const entry = { ...opts, name: names[0], names, handler };
    for (const n of names) {
      if (commands.has(n)) throw new Error(`Duplicate command: ${n}`);
      commands.set(n, entry);
    }
  }

  function onMessage(fn) {
    listeners.push(fn);
  }

  async function run(update) {
    if (update.type !== "message") return;
    const sender = update.from?.id;
    if (sender && banned.has(sender) && !admins.has(sender)) return;
    const text = update.message?.text ?? "";
    const p = cfg.prefix;

    if (p && text.startsWith(p)) {
      const [head, ...args] = text.slice(p.length).trim().split(/\s+/);
      const entry = commands.get((head ?? "").split("@")[0].toLowerCase());
      if (entry) {
        const ctx = buildContext(update, args.filter(Boolean));
        if (entry.owner && !ctx.isOwner) return ctx.reply("This command is for the bot owner only.");
        if (entry.group && !ctx.isGroup) return ctx.reply("This command only works in a group.");
        if (entry.admin && !(await ctx.isAdmin())) return ctx.reply("This command is for admins only.");
        return entry.handler(ctx);
      }
    }

    for (const fn of listeners) await fn(buildContext(update, []));
  }

  function categories() {
    const byCat = new Map();
    for (const e of new Set(commands.values())) {
      const cat = e.category ?? "Other";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(e);
    }
    return byCat;
  }

  return { command, onMessage, run, isGroupAdmin, commands, categories, cfg, banned, admins };
}
