// Anti-link: 1st offence = message deleted + warning; 2nd = deleted + member removed.
// Admins are ignored. State is kept in memory and resets on restart.

const LINK_PATTERNS = [
  /https?:\/\/\S+/i,
  /\b(?:t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|discord\.gg|bit\.ly|tinyurl\.com)\/\S+/i,
];

export const hasLink = (text = "") => LINK_PATTERNS.some((p) => p.test(text));

export function installAntilink(host) {
  const enabled = new Set();
  const offences = new Map();

  host.command({ name: "antilink", category: "Moderation", group: true, admin: true, desc: "on / off: block links" }, async (ctx) => {
    const action = (ctx.args[0] ?? "").toLowerCase();
    if (!["on", "off"].includes(action)) return ctx.reply(`Usage: ${ctx.prefix}antilink on | off`);
    if (action === "on") {
      enabled.add(ctx.chatId);
      return ctx.reply("🟢 Anti-link enabled.");
    }
    enabled.delete(ctx.chatId);
    for (const k of [...offences.keys()]) if (k.startsWith(`${ctx.chatId}:`)) offences.delete(k);
    return ctx.reply("🔴 Anti-link disabled.");
  });

  host.onMessage(async (ctx) => {
    if (!ctx.isGroup || !enabled.has(ctx.chatId)) return;
    if (ctx.update.type !== "message" || !hasLink(ctx.text)) return;
    const userId = ctx.sender.id;
    if (ctx.isOwner || (await ctx.isAdmin())) return;

    const key = `${ctx.chatId}:${userId}`;
    const msgId = ctx.update.message?.id;
    if (msgId) await ctx.bot.deleteMessage(msgId).catch(() => {});

    const count = (offences.get(key) ?? 0) + 1;
    if (count === 1) {
      offences.set(key, 1);
      return ctx.say(`⚠️ @${ctx.sender.display_name ?? "member"}: links are not allowed here.`, { mentions: [userId] });
    }
    offences.delete(key);
    await ctx.bot.removeMember(ctx.chatId, userId).catch(() => {});
    return ctx.say(`🚫 ${ctx.sender.display_name ?? "A member"} was removed for sending links again.`);
  });
}
