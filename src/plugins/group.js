import { CHANNEL_URL } from "./config.js";
import { loadImageBase64 } from "./media.js";

const box = (title, lines) => [`╭─❏ ${title} ❏`, ...lines.map((l) => `│ ${l}`), "╰────────────────"].join("\n");
const MAX_TAGS_PER_MESSAGE = 40;
const WARN_LIMIT = 3;

export function installGroup(host) {
  const cat = "Group";
  const welcomeOff = new Set();          // chats where welcome/goodbye is disabled
  const warns = new Map();               // `${chatId}:${userId}` -> count
  const afk = new Map();                 // userId -> reason

  const actionFailed = (ctx, e) =>
    ctx.reply(`Action failed: ${e.description ?? e.message}. The bot must be an admin of this group.`);

  const targetId = (ctx) => ctx.mentioned ?? null;

  host.command({ name: "groupinfo", aliases: ["ginfo"], category: cat, group: true, desc: "Group details" }, async (ctx) => {
    const chat = await ctx.bot.getChat(ctx.chatId).catch(() => ({}));
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    return ctx.reply(box("GROUP INFO", [
      `Name: ${chat.title ?? "untitled"}`,
      `Members: ${members.length}`,
      `Description: ${chat.description ?? "none"}`,
    ]));
  });

  // Tag card: group picture, name, description, links, then every member as @username.
  host.command({ name: "tagall", aliases: ["all", "everyone"], category: cat, group: true, admin: true, desc: "Tag every member with the group card" }, async (ctx) => {
    const chat = await ctx.bot.getChat(ctx.chatId).catch(() => ({}));
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    const people = members
      .map((m) => ({
        id: m.user_id ?? m.id,
        tag: m.username ? `@${m.username}` : `@${String(m.display_name ?? m.user_id ?? m.id ?? "member").replace(/\s+/g, "_")}`,
      }))
      .filter((p) => p.id);
    if (!people.length) return ctx.reply("No members found.");

    const links = [chat.invite_link, chat.link].filter(Boolean);
    const card = [
      box("TAG ALL", [
        `Group: ${chat.title ?? "untitled"}`,
        `Description: ${chat.description ?? "none"}`,
        `Members: ${people.length}`,
      ]),
      box("LINKS", links.length ? links : [`ARTORA Bots channel: ${CHANNEL_URL}`]),
      `📢 ${ctx.q || "Attention everyone!"}`,
    ].join("\n");

    const chunks = [];
    for (let i = 0; i < people.length; i += MAX_TAGS_PER_MESSAGE) chunks.push(people.slice(i, i + MAX_TAGS_PER_MESSAGE));

    const picture = await loadImageBase64(chat.avatar_url ?? chat.photo_url ?? null);
    for (let i = 0; i < chunks.length; i++) {
      const tags = chunks[i].map((p) => p.tag).join(" ");
      const body = i === 0 ? `${card}\n\n${tags}` : tags;
      const mentions = chunks[i].map((p) => p.id);
      if (i === 0 && picture) await ctx.photo(picture, body, { mentions });
      else await ctx.say(body, { mentions });
    }
  });

  host.command({ name: "admins", aliases: ["adminlist"], category: cat, group: true, desc: "List group admins" }, async (ctx) => {
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    const admins = members.filter((m) => m.role === "admin" || m.is_admin || m.admin);
    if (!admins.length) return ctx.reply("No admins found.");
    const names = admins.map((m) => (m.username ? `@${m.username}` : m.display_name ?? "member"));
    return ctx.say(box("GROUP ADMINS", names), { mentions: admins.map((m) => m.user_id ?? m.id) });
  });

  host.command({ name: "kick", aliases: ["remove", "exclure"], category: cat, group: true, admin: true, desc: "Remove the mentioned member" }, async (ctx) => {
    const who = targetId(ctx);
    if (!who) return ctx.reply(`Mention the member to remove: ${ctx.prefix}kick @user`);
    try { await ctx.bot.removeMember(ctx.chatId, who); return ctx.say("Member removed."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "promote", category: cat, group: true, admin: true, desc: "Make the mentioned member an admin" }, async (ctx) => {
    const who = targetId(ctx);
    if (!who) return ctx.reply("Mention the member.");
    try { await ctx.bot.setAdmin(ctx.chatId, who, true); return ctx.say("Member promoted to admin."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "demote", category: cat, group: true, admin: true, desc: "Remove admin role from the mentioned member" }, async (ctx) => {
    const who = targetId(ctx);
    if (!who) return ctx.reply("Mention the member.");
    try { await ctx.bot.setAdmin(ctx.chatId, who, false); return ctx.say("Admin role removed."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "lock", aliases: ["mute"], category: cat, group: true, admin: true, desc: "Only admins can write" }, async (ctx) => {
    try { await ctx.bot.setWritePolicy(ctx.chatId, "admins"); return ctx.say("🔒 Group locked. Only admins can write."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "unlock", aliases: ["unmute"], category: cat, group: true, admin: true, desc: "Everyone can write" }, async (ctx) => {
    try { await ctx.bot.setWritePolicy(ctx.chatId, "all"); return ctx.say("🔓 Group unlocked. Everyone can write."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "del", aliases: ["delete"], category: cat, group: true, admin: true, desc: "Delete the message you reply to" }, async (ctx) => {
    if (!ctx.replyTo) return ctx.reply("Reply to the message you want to delete.");
    try { await ctx.bot.deleteMessage(ctx.replyTo); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "pin", category: cat, group: true, admin: true, desc: "Pin the message you reply to" }, async (ctx) => {
    if (!ctx.replyTo) return ctx.reply("Reply to the message you want to pin.");
    try { await ctx.bot.pinMessage(ctx.replyTo); return ctx.reply("📌 Message pinned."); }
    catch (e) { return actionFailed(ctx, e); }
  });

  host.command({ name: "welcome", category: cat, group: true, admin: true, desc: "on / off: join and leave messages" }, (ctx) => {
    const v = (ctx.args[0] ?? "").toLowerCase();
    if (!["on", "off"].includes(v)) return ctx.reply(`Usage: ${ctx.prefix}welcome on | off`);
    if (v === "off") welcomeOff.add(ctx.chatId); else welcomeOff.delete(ctx.chatId);
    return ctx.reply(`Welcome messages ${v === "on" ? "enabled" : "disabled"}.`);
  });

  host.command({ name: "warn", category: cat, group: true, admin: true, desc: `Warn a member (${WARN_LIMIT} = removed)` }, async (ctx) => {
    const who = targetId(ctx);
    if (!who) return ctx.reply("Mention the member to warn.");
    const key = `${ctx.chatId}:${who}`;
    const count = (warns.get(key) ?? 0) + 1;
    warns.set(key, count);
    if (count >= WARN_LIMIT) {
      warns.delete(key);
      await ctx.bot.removeMember(ctx.chatId, who).catch(() => {});
      return ctx.say(`🚫 Member removed after ${WARN_LIMIT} warnings.`, { mentions: [who] });
    }
    return ctx.say(`⚠️ Warning ${count}/${WARN_LIMIT} for the mentioned member.`, { mentions: [who] });
  });

  host.command({ name: "resetwarn", category: cat, group: true, admin: true, desc: "Clear a member's warnings" }, (ctx) => {
    const who = targetId(ctx);
    if (!who) return ctx.reply("Mention the member.");
    warns.delete(`${ctx.chatId}:${who}`);
    return ctx.reply("Warnings cleared.");
  });

  host.command({ name: "left", aliases: ["leave"], category: cat, group: true, admin: true, desc: "Make the bot leave this group" }, async (ctx) => {
    await ctx.say("Goodbye 👋");
    return ctx.bot.leaveChat(ctx.chatId);
  });

  host.command({ name: "afk", category: "General", desc: "Set yourself away: .afk reason" }, (ctx) => {
    afk.set(ctx.sender.id, { reason: ctx.q || "away", since: Date.now() });
    return ctx.reply(`You are now AFK: ${ctx.q || "away"}`);
  });

  host.onMessage(async (ctx) => {
    if (ctx.update.type !== "message") return;
    if (afk.has(ctx.sender.id) && !ctx.text.startsWith(ctx.prefix + "afk")) {
      afk.delete(ctx.sender.id);
      await ctx.reply("Welcome back, your AFK status was removed.");
    }
    const mentioned = ctx.update.message?.mentions ?? [];
    for (const id of mentioned) {
      const status = afk.get(id);
      if (status) await ctx.reply(`That member is AFK: ${status.reason}`);
    }
  });

  host.bot.on("member_joined", (u) => {
    if (welcomeOff.has(u.chat.id)) return;
    host.bot.sendMessage(u.chat.id, `Welcome ${u.user.display_name}! Type ${host.cfg.prefix}menu to get started. 🎉`).catch(() => {});
  });
  host.bot.on("member_left", (u) => {
    if (welcomeOff.has(u.chat.id)) return;
    host.bot.sendMessage(u.chat.id, `${u.user.display_name} left the group.`).catch(() => {});
  });
}
