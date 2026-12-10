import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { installPlugins } from "../src/plugins/index.js";
import { hasLink } from "../src/plugins/antilink.js";
import { CHANNEL_URL } from "../src/plugins/config.js";

function fakeBot() {
  const bot = new EventEmitter();
  bot.calls = [];
  const rec = (name) => async (...args) => { bot.calls.push([name, ...args]); return true; };
  for (const m of ["sendMessage", "deleteMessage", "removeMember", "setAdmin", "setWritePolicy", "sendPoll", "sendPhoto", "pinMessage", "leaveChat"]) bot[m] = rec(m);
  bot.reply = async (u, text, extra) => { bot.calls.push(["reply", u.chat.id, text, extra]); return true; };
  bot.getChat = async () => ({ title: "Test Group", description: "A test", avatar_url: null });
  bot.getChatMembers = async () => [
    { user_id: "admin-group", role: "admin", username: "boss", display_name: "Boss" },
    { user_id: "user-1", username: "lea", display_name: "Léa" },
    { user_id: "user-2", display_name: "No Username" },
  ];
  bot.getMe = async () => ({ username: "artora_md" });
  bot.setMyCommands = async () => true;
  return bot;
}

const dm = (text, from = { id: "u" }, id = "m0") => ({ type: "message", message: { id, text }, chat: { id: "p", type: "private" }, from });
const grp = (text, from = { id: "user-1", display_name: "Léa" }, id = "m1", reply_to = null, mentions = []) => ({
  type: "message", message: { id, text, mentions, reply_to }, chat: { id: "g1", type: "group" }, from,
});
const tick = () => new Promise((r) => setImmediate(r));
const lastReply = (bot) => bot.calls.filter((c) => c[0] === "reply").at(-1)[2];
const sentTexts = (bot) => bot.calls.filter((c) => c[0] === "sendMessage").map((c) => c[2]);

test("hasLink detects links and ignores normal text", () => {
  assert.equal(hasLink("see https://example.com"), true);
  assert.equal(hasLink("join t.me/xyz"), true);
  assert.equal(hasLink("hello everyone"), false);
});

test("prefix is '.', and '/' does nothing", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".ping"));
  await bot.emit("message", dm("/ping"));
  await tick();
  const pongs = bot.calls.filter((c) => c[0] === "reply" && c[2].startsWith("🏓 Pong"));
  assert.equal(pongs.length, 1);
});

test("every reply carries the channel footer", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".echo hi"));
  await tick();
  assert.ok(sentTexts(bot).at(-1).includes(CHANNEL_URL));
});

test(".menu sends the photo when an image is loaded, with the menu as caption", async () => {
  const bot = fakeBot();
  installPlugins(bot, { menuImage: "BASE64DATA" });
  await bot.emit("message", dm(".menu"));
  await tick();
  const photo = bot.calls.find((c) => c[0] === "sendPhoto");
  assert.equal(photo[2], "BASE64DATA");
  assert.match(photo[3].caption, /ARTORA MD/);
});

test("category and allmenu also send the photo", async () => {
  const bot = fakeBot();
  installPlugins(bot, { menuImage: "IMG" });
  await bot.emit("message", dm(".menu tools"));
  await bot.emit("message", dm(".allmenu"));
  await tick();
  assert.equal(bot.calls.filter((c) => c[0] === "sendPhoto").length, 2);
});

test(".menu without image falls back to text", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".menu"));
  await tick();
  assert.match(lastReply(bot), /MAIN MENU/);
});

test("group-only command refused in private chat", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".lock"));
  await tick();
  assert.match(lastReply(bot), /only works in a group/);
});

test("admin command refused to ordinary members", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", grp(".lock"));
  await tick();
  assert.equal(bot.calls.some((c) => c[0] === "setWritePolicy"), false);
  assert.match(lastReply(bot), /admins only/);
});

test("ARTORA_ADMIN_IDS can use .lock", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".lock", { id: "boss" }));
  await tick();
  assert.deepEqual(bot.calls.find((c) => c[0] === "setWritePolicy").slice(1), ["g1", "admins"]);
});

test(".tagall sends the card and tags members by username", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".tagall hello", { id: "boss" }));
  await tick();
  const sent = bot.calls.find((c) => c[0] === "sendMessage");
  assert.match(sent[2], /TAG ALL/);
  assert.match(sent[2], /Group: Test Group/);
  assert.match(sent[2], /@lea/);
  assert.match(sent[2], /@No_Username/);
  assert.deepEqual(sent[3].mentions.sort(), ["admin-group", "user-1", "user-2"].sort());
});

test(".del deletes the replied message", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".del", { id: "boss" }, "m2", "m-target"));
  await tick();
  assert.deepEqual(bot.calls.find((c) => c[0] === "deleteMessage").slice(1), ["m-target"]);
});

test(".calc only accepts arithmetic", async () => {
  const bot = fakeBot();
  installPlugins(bot);
  await bot.emit("message", dm(".calc 2*(3+4)"));
  await tick();
  assert.match(lastReply(bot), /2\*\(3\+4\) = 14/);
  await bot.emit("message", dm(".calc process.exit()"));
  await tick();
  assert.match(lastReply(bot), /Usage/);
});

test("warn removes the member at the limit", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  const warn = () => bot.emit("message", grp(".warn", { id: "boss" }, "w", null, ["user-2"]));
  await warn(); await warn(); await warn();
  await tick();
  assert.ok(bot.calls.some((c) => c[0] === "removeMember" && c[2] === "user-2"));
});

test("antilink: warning then removal on second link", async () => {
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

test("antilink ignores group admins", async () => {
  const bot = fakeBot();
  installPlugins(bot, { adminIds: ["boss"] });
  await bot.emit("message", grp(".antilink on", { id: "boss" }, "m0"));
  await bot.emit("message", grp("https://ok.example", { id: "admin-group" }, "m9"));
  await tick();
  assert.equal(bot.calls.some((c) => c[0] === "deleteMessage"), false);
});
