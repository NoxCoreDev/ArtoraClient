import { loadMenuImage } from "./menu-image.js";

const START = Date.now();

const uptime = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 86400)} jours • ${Math.floor((s % 86400) / 3600)} h • ${Math.floor((s % 3600) / 60)} min • ${s % 60} s`;
};

const box = (title, lines) =>
  [`╭─❏ ${title} ❏`, ...lines.map((l) => `│ ${l}`), "╰────────────────"].join("\n");

export function installMenu(host, { botName, owner, menuImage } = {}) {
  const name = botName ?? "ARTORA MD";

  function header(ctx) {
    const rss = Math.round(process.memoryUsage().rss / 1024 / 1024);
    return box(name.toUpperCase(), [
      `Utilisateur : ${ctx.sender.display_name ?? "inconnu"}`,
      `Préfixe : 〔${ctx.prefix}〕`,
      `Uptime : ${uptime(Date.now() - START)}`,
      `RAM : ${rss} MB`,
      `Date : ${new Date().toLocaleString("fr-FR", { timeZone: "UTC" })} UTC`,
      `Propriétaire : ${owner ?? "ARTORA"}`,
    ]);
  }

  function categoryBlock(cat, entries, prefix) {
    const names = entries.map((e) => `${prefix}${e.name}`).sort();
    return box(cat.toUpperCase(), names.map((n) => n));
  }

  function mainText(ctx) {
    const cats = [...host.categories().keys()].sort();
    return [
      header(ctx),
      "",
      box("MAIN MENU", [
        `${ctx.prefix}menu <catégorie> : voir une catégorie`,
        `${ctx.prefix}allmenu : toutes les commandes`,
      ]),
      "",
      box("CATÉGORIES", cats.map((c) => `${ctx.prefix}menu ${c.toLowerCase()}`)),
    ].join("\n");
  }

  async function sendMenu(ctx, text) {
    if (menuImage) {
      return ctx.bot.sendPhoto(ctx.chatId, menuImage, { caption: text, reply_to: ctx.messageId });
    }
    return ctx.reply(text);
  }

  host.command({ name: "menu", aliases: ["help", "aide", "allmenu", "list"], category: "Général", desc: "Affiche le menu" }, async (ctx) => {
    const invoked = ctx.update.message.text.slice(ctx.prefix.length).split(/\s+/)[0].toLowerCase();
    const wanted = (ctx.args[0] ?? "").toLowerCase();

    if (invoked === "allmenu" || wanted === "all") {
      const parts = [...host.categories().entries()].sort(([a], [b]) => a.localeCompare(b))
        .map(([cat, entries]) => categoryBlock(cat, entries, ctx.prefix));
      return ctx.reply([header(ctx), "", ...parts].join("\n\n"));
    }
    if (wanted) {
      const match = [...host.categories().entries()].find(([cat]) => cat.toLowerCase() === wanted);
      if (!match) return ctx.reply(`Catégorie inconnue. Tapez ${ctx.prefix}menu pour la liste.`);
      return ctx.reply([header(ctx), "", categoryBlock(match[0], match[1], ctx.prefix)].join("\n"));
    }
    return sendMenu(ctx, mainText(ctx));
  });

  host.command({ name: "ping", category: "Général", desc: "Tester le bot" }, async (ctx) => {
    const t0 = Date.now();
    await ctx.reply("🏓 pong");
    return ctx.say(`Latence : ${Date.now() - t0} ms`);
  });

  host.command({ name: "info", aliases: ["alive"], category: "Général", desc: `Infos sur ${name}` }, async (ctx) => {
    const me = await ctx.bot.getMe();
    return ctx.reply(box(name.toUpperCase(), [
      `Compte : ${me.username ?? me.display_name ?? "inconnu"}`,
      `Uptime : ${uptime(Date.now() - START)}`,
      `Commandes : ${new Set(host.commands.values()).size}`,
    ]));
  });

  host.command({ name: "moi", category: "Général", desc: "Votre identifiant (ARTORA_ADMIN_IDS)" }, (ctx) =>
    ctx.reply(`Votre identifiant : ${ctx.sender.id}`));

  host.command({ name: "owner", category: "Général", desc: "Contact du propriétaire" }, (ctx) =>
    ctx.reply(`Propriétaire : ${owner ?? "ARTORA"}`));
}
