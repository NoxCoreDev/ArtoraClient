// Outils et amusements : pas d'accès réseau ni de stockage.
const SAFE_EXPR = /^[\d\s+\-*/().%]+$/;

export function installTools(host, { botName = "ARTORA MD" } = {}) {
  host.command({ name: "start", category: "Général", desc: "Accueil" }, (ctx) =>
    ctx.reply(`Bonjour, je suis ${botName}. Tapez ${ctx.prefix}menu pour voir mes commandes.`));

  host.command({ name: "id", category: "Outils", desc: "Identifiant de ce chat" }, (ctx) =>
    ctx.reply(`Chat : ${ctx.chatId}\nVous : ${ctx.sender.id}`));

  host.command({ name: "calc", category: "Outils", desc: "Calcul : .calc 2*(3+4)" }, (ctx) => {
    const expr = ctx.q.trim();
    if (!expr || !SAFE_EXPR.test(expr)) return ctx.reply("Usage : .calc 2*(3+4) (chiffres et + - * / % ( ) seulement)");
    try {
      const result = Function(`"use strict"; return (${expr});`)();
      if (!Number.isFinite(result)) throw new Error("résultat invalide");
      return ctx.reply(`${expr} = ${result}`);
    } catch {
      return ctx.reply("Expression invalide.");
    }
  });

  host.command({ name: "echo", category: "Outils", desc: "Répète votre texte" }, (ctx) =>
    ctx.q ? ctx.say(ctx.q) : ctx.reply("Usage : .echo votre texte"));

  host.command({ name: "time", aliases: ["heure"], category: "Outils", desc: "Date et heure (UTC)" }, (ctx) =>
    ctx.reply(new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC"));

  host.command({ name: "sondage", aliases: ["poll"], category: "Outils", desc: "Question | Option 1 | Option 2" }, (ctx) => {
    const [question, ...options] = ctx.q.split("|").map((s) => s.trim()).filter(Boolean);
    if (!question || options.length < 2) return ctx.reply(`Usage : ${ctx.prefix}sondage Question | Option 1 | Option 2`);
    return ctx.bot.sendPoll(ctx.chatId, question, options.slice(0, 12));
  });

  host.command({ name: "flip", aliases: ["pile"], category: "Jeux", desc: "Pile ou face" }, (ctx) =>
    ctx.reply(Math.random() < 0.5 ? "🪙 Pile" : "🪙 Face"));

  host.command({ name: "dice", aliases: ["de"], category: "Jeux", desc: "Lancer un dé à 6 faces" }, (ctx) =>
    ctx.reply(`🎲 ${1 + Math.floor(Math.random() * 6)}`));

  const ANSWERS = ["Oui.", "Non.", "Peut-être.", "Sans aucun doute.", "Je ne pense pas.", "Demandez plus tard.", "Probablement.", "Impossible à dire."];
  host.command({ name: "8ball", aliases: ["boule"], category: "Jeux", desc: "Posez une question" }, (ctx) => {
    if (!ctx.q) return ctx.reply(`Usage : ${ctx.prefix}8ball votre question`);
    return ctx.reply(`🎱 ${ANSWERS[Math.floor(Math.random() * ANSWERS.length)]}`);
  });
}
