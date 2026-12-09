import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { installPlugins } from "../src/plugins/index.js";
import { hasLink } from "../src/plugins/antilink.js";

// Faux bot : enregistre les appels à la place de l'API
function fakeBot() {
  const bot = new EventEmitter();
  bot.calls = [];
  const rec = (name) => async (...args) => { bot.calls.push([name, ...args]); return true; };
  for (const m of ["sendMessage", "deleteMessage", "removeMember", "setAdmin", "setWritePolicy", "sendPoll", "getChat", "leaveChat"]) bot[m] = rec(m);
  bot.reply = async (u, text) => { bot.calls.push(["reply", u.chat.id, text]); return true; };
  bot.getChatMembers = async () => [{ user_id: "admin-group", role: "admin" }];
  bot.getMe = async () => ({ username: "artora_test" });
  bot.setMyCommands = async () => true;
  return bot;
}

const group = (text, from = { id: "user-1", display_name: "Léa" }, id = "m1") => ({
  type: "message",
  message: { id, text, mentions: [] },
  chat: { id: "g1", type: "group" },
  from,
});

test("hasLink détecte liens et ignore le texte normal", () => {
  assert.equal(hasLink("regarde https://exemple.com"), true);
  assert.equal(hasLink("rejoins t.me/xyz"), true);
  assert.equal(hasLink("bonjour tout le monde"), false);
});

test("commande /menu liste les catégories", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", { type: "message", message: { text: "/menu" }, chat: { id: "p", type: "private" }, from: { id: "u" } });
  await new Promise((r) => setImmediate(r));
  const reply = bot.calls.find((c) => c[0] === "reply");
  assert.match(reply[2], /Général/);
  assert.match(reply[2], /\/ping/);
});

test("commande de groupe refusée en privé", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", { type: "message", message: { text: "/ginfo" }, chat: { id: "p", type: "private" }, from: { id: "u" } });
  await new Promise((r) => setImmediate(r));
  assert.match(bot.calls.find((c) => c[0] === "reply")[2], /uniquement dans un groupe/);
});

test("commande admin refusée à un membre ordinaire", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", { type: "message", message: { text: "/lock" }, chat: { id: "g1", type: "group" }, from: { id: "user-1" } });
  await new Promise((r) => setImmediate(r));
  assert.equal(bot.calls.some((c) => c[0] === "setWritePolicy"), false);
  assert.match(bot.calls.find((c) => c[0] === "reply")[2], /admins/);
});

test("admin ARTORA_ADMIN_IDS peut /lock", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", { type: "message", message: { text: "/lock" }, chat: { id: "g1", type: "group" }, from: { id: "boss" } });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(bot.calls.find((c) => c[0] === "setWritePolicy").slice(1), ["g1", "admins"]);
});

test("antilink : avertissement puis exclusion au second lien", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  const send = (id) => bot.emit("message", group("https://spam.example", { id: "user-1", display_name: "Léa" }, id));

  await bot.emit("message", { type: "message", message: { text: "/antilink on" }, chat: { id: "g1", type: "group" }, from: { id: "boss" } });
  await send("m1");
  await send("m2");
  await new Promise((r) => setImmediate(r));

  const deletes = bot.calls.filter((c) => c[0] === "deleteMessage").map((c) => c[1]);
  assert.deepEqual(deletes, ["m1", "m2"]);
  assert.ok(bot.calls.some((c) => c[0] === "removeMember" && c[2] === "user-1"));
});

test("antilink ignore les admins du groupe", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", { type: "message", message: { text: "/antilink on" }, chat: { id: "g1", type: "group" }, from: { id: "boss" } });
  // admin de groupe selon getChatMembers
  await bot.emit("message", group("https://ok.example", { id: "admin-group" }, "m9"));
  await new Promise((r) => setImmediate(r));
  assert.equal(bot.calls.some((c) => c[0] === "deleteMessage"), false);
});
