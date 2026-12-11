import { EventEmitter } from "node:events";

const idOf = (value) => value?.key?.id ?? value?.id ?? value?.message_id;
const chatOf = (value) => value?.key?.remoteJid ?? value?.chat_id ?? value?.chat?.id;

/** Store local léger pour les bots ARTORA. */
export function makeInMemoryStore({ maxMessagesPerChat = 500 } = {}) {
  const ev = new EventEmitter();
  const chats = new Map();
  const contacts = new Map();
  const messages = new Map();

  const ensureMessages = (chatId) => {
    if (!messages.has(chatId)) messages.set(chatId, new Map());
    return messages.get(chatId);
  };

  const saveMessages = (items = [], chatId = null) => {
    for (const item of items) {
      const id = idOf(item);
      const currentChatId = chatId ?? chatOf(item);
      if (!id || !currentChatId) continue;
      const bucket = ensureMessages(currentChatId);
      bucket.set(id, item);
      while (bucket.size > maxMessagesPerChat) bucket.delete(bucket.keys().next().value);
      ev.emit("messages.set", { chatId: currentChatId, message: item });
    }
  };

  const store = {
    ev,
    chats,
    contacts,
    messages,
    bind(source) {
      const emitter = source?.ev ?? source;
      if (!emitter?.on) throw new TypeError("Le store doit être lié à un EventEmitter");
      emitter.on("messages.upsert", ({ messages: items = [] } = {}) => saveMessages(items));
      emitter.on("chats.upsert", (items = []) => {
        for (const chat of Array.isArray(items) ? items : [items]) {
          if (chat?.id) chats.set(chat.id, chat);
        }
      });
      emitter.on("chats.update", (items = []) => {
        for (const patch of Array.isArray(items) ? items : [items]) {
          if (!patch?.id) continue;
          chats.set(patch.id, { ...chats.get(patch.id), ...patch });
        }
      });
      emitter.on("contacts.upsert", (items = []) => {
        for (const contact of Array.isArray(items) ? items : [items]) {
          if (contact?.id) contacts.set(contact.id, contact);
        }
      });
      return store;
    },
    saveMessages,
    loadMessage(chatId, messageId) { return messages.get(chatId)?.get(messageId); },
    loadMessages(chatId, { limit = 50, before } = {}) {
      const values = [...(messages.get(chatId)?.values() ?? [])];
      return values.filter((m) => !before || (m.timestamp ?? 0) < before).slice(-limit);
    },
    getChat(chatId) { return chats.get(chatId); },
    getContact(userId) { return contacts.get(userId); },
    toJSON() {
      return {
        chats: [...chats.values()],
        contacts: [...contacts.values()],
        messages: [...messages].map(([chatId, bucket]) => [chatId, [...bucket.values()]]),
      };
    },
    fromJSON(data = {}) {
      for (const chat of data.chats ?? []) if (chat?.id) chats.set(chat.id, chat);
      for (const contact of data.contacts ?? []) if (contact?.id) contacts.set(contact.id, contact);
      for (const [chatId, items] of data.messages ?? []) saveMessages(items, chatId);
      return store;
    },
  };

  return store;
}

export default makeInMemoryStore;
