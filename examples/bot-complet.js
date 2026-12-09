// Bot complet ARTORA : commandes, sondages, bienvenue, modération, épinglage.
// Lancer : ARTORA_BOT_TOKEN=<jeton> ARTORA_ADMIN_IDS=<uuid1,uuid2> node examples/bot-complet.js
import { ArtoraBot, ArtoraApiError } from "../src/index.js";

const token = process.env.ARTORA_BOT_TOKEN;
if (!token) {
  console.error("ARTORA_BOT_TOKEN manquant");
  process.exit(1);
}

const ADMINS = new Set((process.env.ARTORA_ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const COOLDOWN_MS = 2000;

const bot = new ArtoraBot({ token });
const lastCall = new Map(); // anti-spam par utilisateur
const isAdmin = (user) => user && ADMINS.has(user.id);
const tooFast = (userId) => {
  const now = Date.now();
  if (now - (lastCall.get(userId) ?? 0) < COOLDOWN_MS) return true;
  lastCall.set(userId, now);
  return false;
};

// ---- Commandes -----------------------------------------------------------

bot.command("start", (u) =>
  bot.reply(u, "Bonjour ! Je suis le bot ARTORA. Tapez /aide pour voir les commandes."),
);

bot.command("aide", (u) =>
  bot.reply(
    u,
    [
      "Commandes disponibles :",
      "/ping : tester le bot",
      "/moi : afficher votre identifiant (pour ARTORA_ADMIN_IDS)",
      "/info : infos sur le bot",
      "/sondage Question | Option 1 | Option 2 : créer un sondage",
      "/epingler : épingler le message auquel vous répondez (admin)",
      "/exclure : exclure l'utilisateur mentionné (admin)",
    ].join("\n"),
  ),
);

bot.command("ping", (u) => bot.reply(u, "pong 🏓"));

// Affiche votre identifiant, à copier dans ARTORA_ADMIN_IDS
bot.command("moi", (u) => bot.reply(u, `Votre identifiant : ${u.from?.id}`));

bot.command("info", async (u) => {
  const me = await bot.getMe();
  const commands = await bot.getMyCommands().catch(() => []);
  return bot.reply(u, `Bot : ${me.username ?? me.display_name ?? "inconnu"} · ${commands.length} commande(s) déclarée(s)`);
});

bot.command("sondage", async (u, args) => {
  const [question, ...options] = args.join(" ").split("|").map((s) => s.trim()).filter(Boolean);
  if (!question || options.length < 2) {
    return bot.reply(u, "Usage : /sondage Question | Option 1 | Option 2");
  }
  return bot.sendPoll(u.chat.id, question, options.slice(0, 12));
});

bot.command("epingler", async (u) => {
  if (!isAdmin(u.from)) return bot.reply(u, "Commande réservée aux admins du bot.");
  const target = u.message?.reply_to;
  if (!target) return bot.reply(u, "Répondez au message à épingler, puis /epingler.");
  await bot.pinMessage(target);
  return bot.reply(u, "Message épinglé 📌");
});

bot.command("exclure", async (u) => {
  if (!isAdmin(u.from)) return bot.reply(u, "Commande réservée aux admins du bot.");
  const mentioned = u.message?.mentions?.[0];
  if (!mentioned) return bot.reply(u, "Mentionnez l'utilisateur à exclure.");
  await bot.removeMember(u.chat.id, mentioned);
  return bot.sendMessage(u.chat.id, "Utilisateur exclu du groupe.");
});

// ---- Événements ----------------------------------------------------------

bot.on("message", async (u) => {
  // Réponse simple à un message non-commande, avec anti-spam
  const text = u.message?.text ?? "";
  if (text.startsWith("/") || tooFast(u.from?.id)) return;
  if (/^(bonjour|salut|hello)\b/i.test(text)) {
    await bot.reply(u, `Salut ${u.from?.display_name ?? ""} 👋`);
  }
});

bot.on("member_joined", (u) =>
  bot.sendMessage(u.chat.id, `Bienvenue ${u.user.display_name} ! Tapez /aide pour commencer. 🎉`),
);

bot.on("member_left", (u) =>
  bot.sendMessage(u.chat.id, `${u.user.display_name} a quitté le groupe.`),
);

bot.on("mention", (u) =>
  bot.sendComment(u.comment.post_id, "Merci de nous avoir mentionnés !", u.comment.id).catch(() => {}),
);

bot.on("follow", (u) => console.log("Nouvel abonné :", u.from?.display_name));

// ---- Gestion des erreurs et arrêt propre ---------------------------------

bot.on("error", (e) => {
  if (e instanceof ArtoraApiError) console.error(`[API ${e.code}] ${e.method} : ${e.description}`);
  else console.error("[bot]", e.message);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    console.log(`${sig} reçu, arrêt du bot.`);
    bot.stop();
    process.exit(0);
  });
}

// ---- Démarrage -----------------------------------------------------------

await bot.setMyCommands([
  { command: "aide", description: "Afficher l'aide" },
  { command: "ping", description: "Tester le bot" },
  { command: "moi", description: "Afficher mon identifiant" },
  { command: "info", description: "Infos sur le bot" },
  { command: "sondage", description: "Créer un sondage" },
  { command: "epingler", description: "Épingler un message (admin)" },
  { command: "exclure", description: "Exclure un membre (admin)" },
]);

const me = await bot.getMe();
console.log(`Bot démarré : ${me.username ?? me.display_name ?? "(sans nom)"}`);
await bot.start();
