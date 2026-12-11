import { test } from "node:test";
import assert from "node:assert/strict";
import { ArtoraBot } from "../src/index.js";

const mockFetch = (responses) => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const r = responses.shift();
    return { status: r.status, json: async () => r.body };
  };
  return calls;
};

test("call envoie le jeton Bot et renvoie result", async () => {
  const calls = mockFetch([{ status: 200, body: { ok: true, result: { id: "b1" } } }]);
  const bot = new ArtoraBot({ token: "123:abc", apiUrl: "https://x/bot-api" });
  const r = await bot.getMe();
  assert.deepEqual(r, { id: "b1" });
  assert.equal(calls[0].url, "https://x/bot-api/getMe");
  assert.equal(calls[0].init.headers.Authorization, "Bot 123:abc");
});

test("429 déclenche une retentative puis succès", async () => {
  mockFetch([
    { status: 429, body: { ok: false, error_code: 429, description: "trop vite" } },
    { status: 200, body: { ok: true, result: true } },
  ]);
  const bot = new ArtoraBot({ token: "1:a", maxRetries: 2 });
  assert.equal(await bot.markRead("c1"), true);
});

test("erreur 403 lève ArtoraApiError", async () => {
  mockFetch([{ status: 403, body: { ok: false, error_code: 403, description: "Action non autorisée" } }]);
  const bot = new ArtoraBot({ token: "1:a", maxRetries: 0 });
  await assert.rejects(() => bot.deleteMessage("m1"), (e) => e.code === 403);
});

test("commande /aide@bot 1 2 est routée avec ses arguments", async () => {
  mockFetch([]);
  const bot = new ArtoraBot({ token: "1:a" });
  let got;
  bot.command("aide", (u, args) => { got = args; });
  await bot._dispatchForTest({ type: "message", message: { text: "/aide@monbot 1 2" }, chat: { id: "c" } });
  assert.deepEqual(got, ["1", "2"]);
});

test("middleware et plugins sont exécutés avant le routage", async () => {
  mockFetch([]);
  const order = [];
  const bot = new ArtoraBot({ token: "1:a" });
  bot.use(async (update, next) => {
    order.push(`before:${update.type}`);
    await next();
    order.push("after");
  });
  bot.plugin((instance) => instance.command("ping", () => order.push("command")));
  await bot._dispatchForTest({ type: "message", message: { text: "/ping" }, chat: { id: "c" } });
  assert.deepEqual(order, ["before:message", "command", "after"]);
  assert.equal(bot.ev, bot);
});

test("helpers média et présence appellent les méthodes ARTORA correspondantes", async () => {
  const calls = mockFetch([
    { status: 200, body: { ok: true, result: { id: "v1" } } },
    { status: 200, body: { ok: true, result: true } },
    { status: 200, body: { ok: true, result: true } },
  ]);
  const bot = new ArtoraBot({ token: "1:a", apiUrl: "https://x/api" });
  await bot.sendVideo("c1", "base64", { caption: "vidéo" });
  await bot.sendTyping("c1");
  await bot.sendMedia("c1", { type: "sticker", data: "base64" });
  assert.equal(new URL(calls[0].url).pathname, "/api/sendVideo");
  assert.equal(new URL(calls[1].url).pathname, "/api/sendChatAction");
  assert.equal(new URL(calls[2].url).pathname, "/api/sendMedia");
  assert.equal(JSON.parse(calls[1].init.body).action, "typing");
});

test("un message émet aussi l’événement normalisé messages.upsert", async () => {
  mockFetch([]);
  const bot = new ArtoraBot({ token: "1:a" });
  let event;
  bot.ev.on("messages.upsert", (value) => { event = value; });
  const message = { id: "m1", text: "hello" };
  await bot._dispatchForTest({ type: "message", message, chat: { id: "c" } });
  assert.deepEqual(event, { messages: [message], type: "notify" });
});

test("surface SDK groupes, profils, interactifs, fichiers et statuts", async () => {
  const calls = mockFetch(Array.from({ length: 10 }, () => ({ status: 200, body: { ok: true, result: true } })));
  const bot = new ArtoraBot({ token: "1:a", apiUrl: "https://x/api" });
  await bot.createGroup("ARTORA", ["u1"]);
  await bot.promoteMember("c1", "u1");
  await bot.sendButtons("c1", "Choisis", [{ id: "yes", text: "Oui" }]);
  await bot.sendQuiz("c1", "2+2 ?", ["3", "4"], 1);
  await bot.uploadFile({ name: "a.txt", data: "YWJj" });
  await bot.downloadFile("f1");
  await bot.setMyBio("Bot ARTORA");
  await bot.updatePresence("c1", "online");
  await bot.sendStatus({ text: "Disponible" });
  await bot.getInviteLink("c1");
  const methods = calls.map(({ url }) => url.split("/").pop());
  assert.deepEqual(methods, [
    "createGroup", "setAdmin", "sendButtons", "sendPoll", "uploadFile",
    "downloadFile", "setMyBio", "setPresence", "sendStatus", "getInviteLink",
  ]);
});
