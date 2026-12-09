// Anti-lien : 1re infraction = message supprimé + avertissement ; 2e = suppression + exclusion.
// Les messages des admins sont ignorés. L'état est gardé en mémoire (perdu au redémarrage).

const LINK_PATTERNS = [
  /https?:\/\/\S+/i,
  /\b(?:t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|discord\.gg|bit\.ly|tinyurl\.com)\/\S+/i,
];

export const hasLink = (text = "") => LINK_PATTERNS.some((p) => p.test(text));

export function installAntilink(host) {
  const enabled = new Set();   // chatId actifs
  const warnings = new Map();  // `${chatId}:${userId}` -> nombre d'avertissements

  host.command({ name: "antilink", category: "Modération", group: true, admin: true, desc: "on / off" }, async (ctx) => {
    const action = (ctx.args[0] ?? "").toLowerCase();
    if (!["on", "off"].includes(action)) return ctx.reply("Usage : /antilink on | off");
    if (action === "on") {
      enabled.add(ctx.chatId);
      return ctx.reply("🟢 Anti-lien activé.");
    }
    enabled.delete(ctx.chatId);
    for (const k of [...warnings.keys()]) if (k.startsWith(`${ctx.chatId}:`)) warnings.delete(k);
    return ctx.reply("🔴 Anti-lien désactivé.");
  });

  host.onMessage(async (ctx) => {
    if (!ctx.isGroup || !enabled.has(ctx.chatId)) return;
    if (ctx.update.type !== "message" || !hasLink(ctx.text)) return;
    const userId = ctx.sender.id;
    if (ctx.isOwner || (await ctx.isAdmin())) return;

    const key = `${ctx.chatId}:${userId}`;
    const msgId = ctx.update.message?.id;
    if (msgId) await ctx.bot.deleteMessage(msgId).catch(() => {});

    const count = (warnings.get(key) ?? 0) + 1;
    if (count === 1) {
      warnings.set(key, 1);
      return ctx.say(`⚠️ @${ctx.sender.display_name ?? "membre"} : les liens ne sont pas autorisés.`,
        { mentions: [userId] });
    }
    warnings.delete(key);
    await ctx.bot.removeMember(ctx.chatId, userId).catch(() => {});
    return ctx.say(`🚫 ${ctx.sender.display_name ?? "Membre"} a été exclu pour envoi répété de liens.`);
  });
}
