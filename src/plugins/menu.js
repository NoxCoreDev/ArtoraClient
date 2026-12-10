import { CHANNEL_URL } from "./config.js";

const START = Date.now();
const uptime = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
};
const box = (title, lines) => [`╭─❏ ${title} ❏`, ...lines.map((l) => `│ ${l}`), "╰────────────────"].join("\n");

export function installMenu(host, { botName = "ARTORA MD", owner = "ARTORA", menuImage = null } = {}) {
  function header(ctx) {
    const rss = Math.round(process.memoryUsage().rss / 1024 / 1024);
    const total = new Set(host.commands.values()).size;
    return box(botName.toUpperCase(), [
      `User: ${ctx.sender.display_name ?? "unknown"}`,
      `Prefix: 〔${ctx.prefix}〕`,
      `Uptime: ${uptime(Date.now() - START)}`,
      `RAM: ${rss} MB`,
      `Commands: ${total}`,
      `Owner: ${owner}`,
    ]);
  }

  function categoryBlock(cat, entries, prefix) {
    const lines = entries.map((e) => `${prefix}${e.name}${e.desc ? ` — ${e.desc}` : ""}`).sort();
    return box(cat.toUpperCase(), lines);
  }

  // Every menu goes through here, so the image shows on all of them.
  async function send(ctx, text) {
    if (menuImage) return ctx.photo(menuImage, text);
    return ctx.reply(text);
  }

  host.command({ name: "menu", aliases: ["help", "list", "allmenu"], category: "General", desc: "Show the menu" }, async (ctx) => {
    const invoked = ctx.text.slice(ctx.prefix.length).split(/\s+/)[0].toLowerCase();
    const wanted = (ctx.args[0] ?? "").toLowerCase();
    const cats = [...host.categories().entries()].sort(([a], [b]) => a.localeCompare(b));

    if (invoked === "allmenu" || wanted === "all") {
      return send(ctx, [header(ctx), ...cats.map(([c, e]) => categoryBlock(c, e, ctx.prefix))].join("\n\n"));
    }
    if (wanted) {
      const match = cats.find(([c]) => c.toLowerCase() === wanted);
      if (!match) return send(ctx, `Unknown category "${wanted}". Type ${ctx.prefix}menu to see the list.`);
      return send(ctx, [header(ctx), categoryBlock(match[0], match[1], ctx.prefix)].join("\n"));
    }
    return send(ctx, [
      header(ctx),
      "",
      box("MAIN MENU", [
        `${ctx.prefix}menu <category> — show one category`,
        `${ctx.prefix}allmenu — show every command`,
      ]),
      "",
      box("CATEGORIES", cats.map(([c]) => `${ctx.prefix}menu ${c.toLowerCase()}`)),
    ].join("\n"));
  });

  host.command({ name: "ping", category: "General", desc: "Check bot speed" }, async (ctx) => {
    const t0 = Date.now();
    await ctx.reply("🏓 Pong");
    return ctx.say(`Latency: ${Date.now() - t0} ms`);
  });

  host.command({ name: "info", aliases: ["alive", "about"], category: "General", desc: "About this bot" }, async (ctx) => {
    const me = await ctx.bot.getMe();
    return send(ctx, box(botName.toUpperCase(), [
      `Account: ${me.username ?? me.display_name ?? "unknown"}`,
      `Uptime: ${uptime(Date.now() - START)}`,
      `Commands: ${new Set(host.commands.values()).size}`,
      `Owner: ${owner}`,
    ]));
  });

  host.command({ name: "myid", aliases: ["moi", "id"], category: "General", desc: "Your user ID and this chat ID" }, (ctx) =>
    ctx.reply(`Your ID: ${ctx.sender.id}\nChat ID: ${ctx.chatId}`));

  host.command({ name: "owner", category: "General", desc: "Owner info" }, (ctx) => ctx.reply(`Owner: ${owner}`));

  host.command({ name: "channel", aliases: ["news"], category: "General", desc: "Open the ARTORA Bots channel" }, (ctx) =>
    ctx.reply(`Join the ARTORA Bots channel: ${CHANNEL_URL}`));
}
