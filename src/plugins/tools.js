// Utilities and everyday commands. No network or storage access.
const SAFE_EXPR = /^[\d\s+\-*/().%]+$/;

export function installTools(host, { botName = "ARTORA MD" } = {}) {
  host.command({ name: "start", category: "General", desc: "Welcome message" }, (ctx) =>
    ctx.reply(`Hello, I am ${botName}. Type ${ctx.prefix}menu to see my commands.`));

  host.command({ name: "calc", aliases: ["calculate"], category: "Tools", desc: "Calculate: .calc 2*(3+4)" }, (ctx) => {
    const expr = ctx.q.trim();
    if (!expr || !SAFE_EXPR.test(expr)) return ctx.reply(`Usage: ${ctx.prefix}calc 2*(3+4) (digits and + - * / % ( ) only)`);
    try {
      const result = Function(`"use strict"; return (${expr});`)();
      if (!Number.isFinite(result)) throw new Error("invalid result");
      return ctx.reply(`${expr} = ${result}`);
    } catch {
      return ctx.reply("Invalid expression.");
    }
  });

  host.command({ name: "echo", aliases: ["say"], category: "Tools", desc: "Repeat your text" }, (ctx) =>
    ctx.q ? ctx.say(ctx.q) : ctx.reply(`Usage: ${ctx.prefix}echo your text`));

  host.command({ name: "time", aliases: ["date"], category: "Tools", desc: "Current date and time (UTC)" }, (ctx) =>
    ctx.reply(`${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC`));

  host.command({ name: "upper", category: "Tools", desc: "UPPERCASE text" }, (ctx) =>
    ctx.q ? ctx.reply(ctx.q.toUpperCase()) : ctx.reply(`Usage: ${ctx.prefix}upper text`));

  host.command({ name: "lower", category: "Tools", desc: "lowercase text" }, (ctx) =>
    ctx.q ? ctx.reply(ctx.q.toLowerCase()) : ctx.reply(`Usage: ${ctx.prefix}lower text`));

  host.command({ name: "reverse", category: "Tools", desc: "Reverse text" }, (ctx) =>
    ctx.q ? ctx.reply([...ctx.q].reverse().join("")) : ctx.reply(`Usage: ${ctx.prefix}reverse text`));

  host.command({ name: "count", aliases: ["wc"], category: "Tools", desc: "Count words and characters" }, (ctx) => {
    if (!ctx.q) return ctx.reply(`Usage: ${ctx.prefix}count your text`);
    const words = ctx.q.trim().split(/\s+/).length;
    return ctx.reply(`Words: ${words}\nCharacters: ${[...ctx.q].length}`);
  });

  host.command({ name: "poll", aliases: ["sondage"], category: "Tools", desc: "Poll: .poll Question | A | B" }, (ctx) => {
    const [question, ...options] = ctx.q.split("|").map((s) => s.trim()).filter(Boolean);
    if (!question || options.length < 2) return ctx.reply(`Usage: ${ctx.prefix}poll Question | Option 1 | Option 2`);
    return ctx.bot.sendPoll(ctx.chatId, question, options.slice(0, 12));
  });

  host.command({ name: "ask", aliases: ["8ball"], category: "Fun", desc: "Ask the magic 8-ball" }, (ctx) => {
    if (!ctx.q) return ctx.reply(`Usage: ${ctx.prefix}ask your question`);
    const answers = ["Yes.", "No.", "Maybe.", "Without a doubt.", "I don't think so.", "Ask again later.", "Probably.", "Impossible to say."];
    return ctx.reply(`🎱 ${answers[Math.floor(Math.random() * answers.length)]}`);
  });

  host.command({ name: "flip", aliases: ["coin"], category: "Fun", desc: "Heads or tails" }, (ctx) =>
    ctx.reply(Math.random() < 0.5 ? "🪙 Heads" : "🪙 Tails"));

  host.command({ name: "dice", aliases: ["roll"], category: "Fun", desc: "Roll a six-sided die" }, (ctx) =>
    ctx.reply(`🎲 ${1 + Math.floor(Math.random() * 6)}`));

  host.command({ name: "rate", category: "Fun", desc: "Rate something out of 10" }, (ctx) => {
    if (!ctx.q) return ctx.reply(`Usage: ${ctx.prefix}rate something`);
    return ctx.reply(`⭐ I rate "${ctx.q}" ${1 + Math.floor(Math.random() * 10)}/10`);
  });

  host.command({ name: "choose", aliases: ["pick"], category: "Fun", desc: "Pick one: .choose a | b | c" }, (ctx) => {
    const options = ctx.q.split("|").map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) return ctx.reply(`Usage: ${ctx.prefix}choose option A | option B`);
    return ctx.reply(`I choose: ${options[Math.floor(Math.random() * options.length)]}`);
  });
}
