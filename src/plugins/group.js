export function installGroup(host) {
  const cat = "Groupe";

  host.command({ name: "ginfo", category: cat, group: true, desc: "Infos sur le groupe" }, async (ctx) => {
    const chat = await ctx.bot.getChat(ctx.chatId);
    const members = await ctx.bot.getChatMembers(ctx.chatId).catch(() => []);
    return ctx.reply(`Groupe : ${chat.title ?? "sans titre"}\nMembres : ${members.length}`);
  });

  host.command({ name: "kick", aliases: ["exclure"], category: cat, group: true, admin: true, desc: "Exclure le membre mentionné" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre à exclure.");
    try {
      await ctx.bot.removeMember(ctx.chatId, ctx.mentioned);
      return ctx.say("Membre exclu.");
    } catch (e) {
      return ctx.reply(`Impossible : ${e.description ?? e.message}. Le bot doit être administrateur.`);
    }
  });

  host.command({ name: "promote", category: cat, group: true, admin: true, desc: "Nommer admin le membre mentionné" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre.");
    await ctx.bot.setAdmin(ctx.chatId, ctx.mentioned, true);
    return ctx.say("Membre nommé admin.");
  });

  host.command({ name: "demote", category: cat, group: true, admin: true, desc: "Retirer le rôle admin du membre mentionné" }, async (ctx) => {
    if (!ctx.mentioned) return ctx.reply("Mentionnez le membre.");
    await ctx.bot.setAdmin(ctx.chatId, ctx.mentioned, false);
    return ctx.say("Rôle admin retiré.");
  });

  host.command({ name: "lock", category: cat, group: true, admin: true, desc: "Seuls les admins peuvent écrire" }, async (ctx) => {
    await ctx.bot.setWritePolicy(ctx.chatId, "admins");
    return ctx.say("🔒 Groupe verrouillé : seuls les admins écrivent.");
  });

  host.command({ name: "unlock", category: cat, group: true, admin: true, desc: "Tout le monde peut écrire" }, async (ctx) => {
    await ctx.bot.setWritePolicy(ctx.chatId, "all");
    return ctx.say("🔓 Groupe déverrouillé.");
  });

  host.command({ name: "left", aliases: ["leave"], category: cat, group: true, admin: true, desc: "Faire quitter le bot" }, async (ctx) => {
    await ctx.say("Au revoir 👋");
    return ctx.bot.leaveChat(ctx.chatId);
  });

  // Bienvenue et départ (événements émis par le SDK)
  host.bot.on("member_joined", (u) =>
    host.bot.sendMessage(u.chat.id, `Bienvenue ${u.user.display_name} ! Tapez /menu pour commencer. 🎉`).catch(() => {}));
  host.bot.on("member_left", (u) =>
    host.bot.sendMessage(u.chat.id, `${u.user.display_name} a quitté le groupe.`).catch(() => {}));
}
