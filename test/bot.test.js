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
