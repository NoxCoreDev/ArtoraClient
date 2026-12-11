import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { makeInMemoryStore } from "../src/index.js";

test("store conserve messages, chats et contacts", () => {
  const store = makeInMemoryStore({ maxMessagesPerChat: 2 });
  store.saveMessages([
    { id: "m1", chat_id: "c1", text: "one" },
    { id: "m2", chat_id: "c1", text: "two" },
    { id: "m3", chat_id: "c1", text: "three" },
  ]);
  store.chats.set("c1", { id: "c1", title: "Groupe" });
  store.contacts.set("u1", { id: "u1", name: "Nox" });
  assert.equal(store.loadMessage("c1", "m1"), undefined);
  assert.equal(store.loadMessage("c1", "m3").text, "three");
  assert.equal(store.getChat("c1").title, "Groupe");
  assert.equal(store.getContact("u1").name, "Nox");
});

test("store se lie aux événements normalisés", () => {
  const emitter = new EventEmitter();
  const store = makeInMemoryStore().bind(emitter);
  emitter.emit("messages.upsert", { messages: [{ id: "m1", chat_id: "c1", text: "hello" }] });
  emitter.emit("chats.upsert", [{ id: "c1", title: "Chat" }]);
  emitter.emit("contacts.upsert", [{ id: "u1", name: "User" }]);
  assert.equal(store.loadMessage("c1", "m1").text, "hello");
  assert.equal(store.getChat("c1").title, "Chat");
  assert.equal(store.getContact("u1").name, "User");
});

test("store peut être sérialisé et restauré", () => {
  const source = makeInMemoryStore();
  source.saveMessages([{ id: "m1", chat_id: "c1", text: "persist" }]);
  const restored = makeInMemoryStore().fromJSON(source.toJSON());
  assert.equal(restored.loadMessage("c1", "m1").text, "persist");
});
