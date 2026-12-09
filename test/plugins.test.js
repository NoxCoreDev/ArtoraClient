import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { installPlugins } from "../src/plugins/index.js";
import { hasLink } from "../src/plugins/antilink.js";

function fakeBot() {
  const bot = new EventEmitter();
  bot.calls = [];
  const rec = (name) => async (...args) => { bot.calls.push([name, ...args]); return true; };
  for (const m of ["sendMessage", "deleteMessage", "removeMember", "setAdmin", "setWritePolicy", "sendPoll", "sendPhoto", "pinMessage", "getChat", "leaveChat"]) bot[m] = rec(m);
  bot.reply = async (u, text) => { bot.calls.push(["reply", u.chat.id, text]); return true; };
  bot.getChatMembers = async () => [{ user_id: "admin-group", role: "admin" }];
  bot.getMe = async () => ({ username: "artora_md" });
  bot.setMyCommands = async () => true;
  return bot;
}

const dm = (text, from = { id: "u" }, id = "m0") => ({ type: "message", message: { id, text }, chat: { id: "p", type: "private" }, from });
const grp = (text, from = { id: "user-1", display_name: "Léa" }, id = "m1", reply_to = null) => ({
  type: "message", message: { id, text, mentions: [], reply_to }, chat: { id: "g1", type: "group" }, from,
});
const tick = () => new Promise((r) => setImmediate(r));
const lastReply = (bot) => bot.calls.filter((c) => c[0] === "reply").at(-1)[2];

test("hasLink détecte liens et ignore le texte normal", () => {
  assert.equal(hasLink("regarde https://exemple.com"), true);
  assert.equal(hasLink("rejoins t.me/xyz"), true);
  assert.equal(hasLink("bonjour tout le monde"), false);
});

test("le préfixe par défaut est '.' et '/' n'est plus une commande", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".ping"));
  await bot.emit("message", dm("/ping"));
  await tick();
  const replies = bot.calls.filter((c) => c[0] === "reply").map((c) => c[2]);
  assert.equal(replies.filter((t) => t === "🏓 pong").length, 1);
});

test(".menu sans image envoie le menu texte avec le nom ARTORA MD", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".menu"));
  await tick();
  assert.match(lastReply(bot), /ARTORA MD/);
  assert.match(lastReply(bot), /\.menu/);
});

test(".menu avec image envoie une photo avec le menu en légende", async () => {
  const bot = fakeBot();
  installPlugins(bot, { menuImage: "BASE64DATA" });
  await bot.emit("message", dm(".menu"));
  await tick();
  const photo = bot.calls.find((c) => c[0] === "sendPhoto");
  assert.equal(photo[2], "BASE64DATA");
  assert.match(photo[3].caption, /ARTORA MD/);
});

test(".menu <catégorie> affiche la catégorie demandée", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".menu groupe"));
  await tick();
  assert.match(lastReply(bot), /GROUPE/);
  assert.match(lastReply(bot), /\.kick/);
});

test("commande de groupe refusée en privé", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".lock"));
  await tick();
  assert.match(lastReply(bot), /uniquement dans un groupe/);
});

test("commande admin refusée à un membre ordinaire", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", grp(".lock"));
  await tick();
  assert.equal(bot.calls.some((c) => c[0] === "setWritePolicy"), false);
  assert.match(lastReply(bot), /admins/);
});

test("ARTORA_ADMIN_IDS peut utiliser .lock", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".lock", { id: "boss" }));
  await tick();
  assert.deepEqual(bot.calls.find((c) => c[0] === "setWritePolicy").slice(1), ["g1", "admins"]);
});

test(".del supprime le message auquel on répond", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".del", { id: "boss" }, "m2", "m-target"));
  await tick();
  assert.deepEqual(bot.calls.find((c) => c[0] === "deleteMessage").slice(1), ["m-target"]);
});

test(".calc refuse le code et calcule les expressions simples", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".calc 2*(3+4)"));
  await tick();
  assert.equal(lastReply(bot), "2*(3+4) = 14");
  await bot.emit("message", dm(".calc process.exit()"));
  await tick();
  assert.match(lastReply(bot), /Usage/);
});

test("antilink : avertissement puis exclusion au second lien", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".antilink on", { id: "boss" }, "m0"));
  await bot.emit("message", grp("https://spam.example", { id: "user-1", display_name: "Léa" }, "m1"));
  await bot.emit("message", grp("https://spam.example", { id: "user-1", display_name: "Léa" }, "m2"));
  await tick();
  const deletes = bot.calls.filter((c) => c[0] === "deleteMessage").map((c) => c[1]);
  assert.deepEqual(deletes, ["m1", "m2"]);
  assert.ok(bot.calls.some((c) => c[0] === "removeMember" && c[2] === "user-1"));
});

test("antilink ignore les admins du groupe", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".antilink on", { id: "boss" }, "m0"));
  await bot.emit("message", grp("https://ok.example", { id: "admin-group" }, "m9"));
  await tick();
  assert.equal(bot.calls.some((c) => c[0] === "deleteMessage"), false);
});
