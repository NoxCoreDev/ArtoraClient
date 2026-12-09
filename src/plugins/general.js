export function installGeneral(host) {
  host.command({ name: "start", category: "Général", desc: "Accueil" }, (ctx) =>
    ctx.reply("Bonjour ! Tapez /menu pour voir les commandes."));

  host.command({ name: "menu", aliases: ["aide", "help"], category: "Général", desc: "Liste des commandes" }, (ctx) =>
    ctx.reply(host.menu()));

  host.command({ name: "ping", category: "Général", desc: "Tester le bot" }, async (ctx) => {
    const t0 = Date.now();
    await ctx.reply("pong 🏓");
    return ctx.say(`Latence : ${Date.now() - t0} ms`);
  });

  host.command({ name: "info", category: "Général", desc: "Infos sur le bot" }, async (ctx) => {
    const me = await ctx.bot.getMe();
    return ctx.reply(`Bot : ${me.username ?? me.display_name ?? "inconnu"}`);
  });

  host.command({ name: "moi", category: "Général", desc: "Votre identifiant (pour ARTORA_ADMIN_IDS)" }, (ctx) =>
    ctx.reply(`Votre identifiant : ${ctx.sender.id}`));

  host.command({ name: "sondage", category: "Général", desc: "Question | Option 1 | Option 2" }, (ctx) => {
    const [question, ...options] = ctx.args.join(" ").split("|").map((s) => s.trim()).filter(Boolean);
    if (!question || options.length < 2) return ctx.reply("Usage : /sondage Question | Option 1 | Option 2");
    return ctx.bot.sendPoll(ctx.chatId, question, options.slice(0, 12));
  });
}
