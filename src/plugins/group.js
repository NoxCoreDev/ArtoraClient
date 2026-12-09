export function installGroup(host) {
  const cat = "Groupe";
  const fail = (ctx, e) => ctx.reply(`Action impossible : ${e.description ?? e.message}. Le bot doit être administrateur du groupe.`);

  host.command({ name: "ginfo", category: cat, group: true, desc: "Infos sur le groupe" }, async (ctx) => {
    const chat = await ctx.bot.getChat(ctx.chatId);
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    return ctx.reply(`Groupe : ${chat.title ?? "sans titre"}\nMembres : ${members.length}`);
  });

  host.command({ name: "tagall", aliases: ["all"], category: cat, group: true, admin: true, desc: "Mentionner tous les membres" }, async (ctx) => {
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    const ids = members.map((m) => m.user_id ?? m.id).filter(Boolean);
    if (!ids.length) return ctx.reply("Aucun membre trouvé.");
    const text = (ctx.q ? `${ctx.q}\n` : "") + ids.map((id) => `@${String(id).slice(0, 8)}`).join(" ");
    return ctx.say(text, { mentions: ids });
  });

  host.command({ name: "kick", aliases: ["exclure"], category: cat, group: true, admin: true, desc: "Exclure le membre mentionné" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre à exclure.");
    try {
      await ctx.bot.removeMember(ctx.chatId, ctx.mentioned);
      return ctx.say("Membre exclu.");
    } catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "promote", category: cat, group: true, admin: true, desc: "Nommer admin le membre mentionné" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre.");
    try { await ctx.bot.setAdmin(ctx.chatId, ctx.mentioned, true); return ctx.say("Membre nommé admin."); }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "demote", category: cat, group: true, admin: true, desc: "Retirer le rôle admin" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre.");
    try { await ctx.bot.setAdmin(ctx.chatId, ctx.mentioned, false); return ctx.say("Rôle admin retiré."); }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "lock", category: cat, group: true, admin: true, desc: "Seuls les admins écrivent" }, async (ctx) => {
    try { await ctx.bot.setWritePolicy(ctx.chatId, "admins"); return ctx.say("🔒 Groupe verrouillé."); }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "unlock", category: cat, group: true, admin: true, desc: "Tout le monde écrit" }, async (ctx) => {
    try { await ctx.bot.setWritePolicy(ctx.chatId, "all"); return ctx.say("🔓 Groupe déverrouillé."); }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "del", aliases: ["delete"], category: cat, group: true, admin: true, desc: "Supprimer le message auquel vous répondez" }, async (ctx) => {
    if (!ctx.replyTo) return ctx.reply("Répondez au message à supprimer.");
    try { await ctx.bot.deleteMessage(ctx.replyTo); return; }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "pin", aliases: ["epingler"], category: cat, group: true, admin: true, desc: "Épingler le message auquel vous répondez" }, async (ctx) => {
    if (!ctx.replyTo) return ctx.reply("Répondez au message à épingler.");
    try { await ctx.bot.pinMessage(ctx.replyTo); return ctx.reply("📌 Message épinglé."); }
    catch (e) { return fail(ctx, e); }
  });

  host.command({ name: "left", aliases: ["leave"], category: cat, group: true, admin: true, desc: "Faire quitter le bot" }, async (ctx) => {
    await ctx.say("Au revoir 👋");
    return ctx.bot.leaveChat(ctx.chatId);
  });

  // Bienvenue et départ
  host.bot.on("member_joined", (u) =>
    host.bot.sendMessage(u.chat.id, `Bienvenue ${u.user.display_name} ! Tapez .menu pour commencer. 🎉`).catch(() => {}));
  host.bot.on("member_left", (u) =>
    host.bot.sendMessage(u.chat.id, `${u.user.display_name} a quitté le groupe.`).catch(() => {}));
}
