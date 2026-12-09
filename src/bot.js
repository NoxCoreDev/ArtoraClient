import { EventEmitter } from "node:events";
import { API_URL } from "./config.js";
import { ArtoraApiError } from "./errors.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Client d'un bot officiel ARTORA.
 * Événements : 'update', 'message', 'member_joined', 'member_left', 'chat_joined',
 * 'chat_left', 'comment', 'mention', 'follow', 'error'.
 * Les commandes (/aide, /ping…) se déclarent avec bot.command(nom, handler).
 */
export class ArtoraBot extends EventEmitter {
  #commands = new Map();
  #running = false;
  #offset = 0;

  /**
   * @param {object} opts
   * @param {string} opts.token  Jeton « <id>:<secret> » affiché une seule fois à la création du bot
   * @param {string} [opts.apiUrl]  URL de l'API (défaut : API ARTORA)
   * @param {number} [opts.maxRetries=3]  Retentatives automatiques sur 429 / erreurs réseau
   */
  constructor({ token, apiUrl = API_URL, maxRetries = 3 } = {}) {
    super();
    if (!token) throw new Error("token requis (Paramètres › Développeurs › Nouveau bot)");
    this.token = token;
    this.apiUrl = apiUrl.replace(/\/$/, "");
    this.maxRetries = maxRetries;
  }

  /** Appel brut d'une méthode de l'API. Renvoie `result` ou lève ArtoraApiError. */
  async call(method, params = {}) {
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetch(`${this.apiUrl}/${method}`, {
          method: "POST",
          headers: { Authorization: `Bot ${this.token}`, "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
      } catch (e) {
        if (attempt < this.maxRetries) { await sleep(1000 * 2 ** attempt); continue; }
        throw e;
      }
      const data = await res.json().catch(() => ({ ok: false, error_code: res.status, description: res.statusText }));
      if (data.ok) return data.result;
      if (data.error_code === 429 && attempt < this.maxRetries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new ArtoraApiError(data.error_code ?? res.status, data.description ?? "Erreur inconnue", method);
    }
  }

  // ---- Bot -------------------------------------------------------------

  getMe() { return this.call("getMe"); }
  getSession() { return this.call("getSession"); }
  setMyCommands(commands) { return this.call("setMyCommands", { commands }); }
  getMyCommands() { return this.call("getMyCommands"); }
  deleteMyCommands() { return this.call("deleteMyCommands"); }
  getUser({ user_id, username }) { return this.call("getUser", { user_id, username }); }

  // ---- Webhook ---------------------------------------------------------

  setWebhook(url, { secret_token, drop_pending_updates = false } = {}) {
    return this.call("setWebhook", { url, secret_token, drop_pending_updates });
  }
  deleteWebhook(opts = {}) { return this.call("deleteWebhook", opts); }
  getWebhookInfo() { return this.call("getWebhookInfo"); }

  /**
   * Pour un serveur HTTP (Express, Fastify…) : appeler avec le body JSON reçu.
   * Vérifier avant l'en-tête X-Artora-Bot-Secret, puis répondre 200 sans attendre.
   */
  handleUpdate(update) {
    this.#dispatch(update).catch((e) => this.emit("error", e));
  }

  // ---- Commandes et événements ----------------------------------------

  /** bot.command('aide', async (update, args) => { ... }) */
  command(name, handler) {
    this.#commands.set(name.toLowerCase(), handler);
    return this;
  }

  // ---- Réception par interrogation longue ------------------------------

  /** Démarre la boucle getUpdates. Incompatible avec un webhook actif (erreur 409). */
  async start({ limit = 50, timeout = 25 } = {}) {
    this.#running = true;
    while (this.#running) {
      try {
        const updates = await this.call("getUpdates", { offset: this.#offset, limit, timeout });
        for (const u of updates) {
          this.#offset = u.update_id + 1;
          await this.#dispatch(u).catch((e) => this.emit("error", e));
        }
      } catch (e) {
        this.emit("error", e);
        await sleep(3000);
      }
    }
  }

  stop() { this.#running = false; }

  // ---- Méthodes raccourcies --------------------------------------------

  sendMessage(chat_id, text, extra = {}) {
    return this.call("sendMessage", { chat_id, text, ...extra });
  }
  reply(update, text, extra = {}) {
    return this.sendMessage(update.chat.id, text, { reply_to: update.message?.id, ...extra });
  }
  sendPhoto(chat_id, photo_base64, extra = {}) {
    return this.call("sendPhoto", { chat_id, photo_base64, ...extra });
  }
  sendPoll(chat_id, question, options, extra = {}) {
    return this.call("sendPoll", { chat_id, question, options, ...extra });
  }
  editMessage(message_id, text) { return this.call("editMessage", { message_id, text }); }
  deleteMessage(message_id) { return this.call("deleteMessage", { message_id }); }
  pinMessage(message_id, pinned = true) { return this.call("pinMessage", { message_id, pinned }); }
  setReaction(message_id, emoji) { return this.call("setReaction", { message_id, emoji }); }
  markRead(chat_id) { return this.call("markRead", { chat_id }); }
  getMessages(chat_id, opts = {}) { return this.call("getMessages", { chat_id, ...opts }); }
  getFileUrl(path, bucket) { return this.call("getFileUrl", { path, bucket }); }

  getChats() { return this.call("getChats"); }
  getChat(chat_id) { return this.call("getChat", { chat_id }); }
  getChatMembers(chat_id) { return this.call("getChatMembers", { chat_id }); }
  removeMember(chat_id, user_id) { return this.call("removeMember", { chat_id, user_id }); }
  setAdmin(chat_id, user_id, admin = true) { return this.call("setAdmin", { chat_id, user_id, admin }); }
  setWritePolicy(chat_id, policy) { return this.call("setWritePolicy", { chat_id, policy }); }
  joinGroup(invite_code) { return this.call("joinGroup", { invite_code }); }
  leaveChat(chat_id) { return this.call("leaveChat", { chat_id }); }

  createPost(params) { return this.call("createPost", params); }
  deletePost(post_id) { return this.call("deletePost", { post_id }); }
  getPost(post_id) { return this.call("getPost", { post_id }); }
  getComments(post_id, opts = {}) { return this.call("getComments", { post_id, ...opts }); }
  sendComment(post_id, text, reply_to) { return this.call("sendComment", { post_id, text, reply_to }); }
  deleteComment(comment_id) { return this.call("deleteComment", { comment_id }); }
  likePost(post_id, liked = true) { return this.call("likePost", { post_id, liked }); }

  // ---- Interne ---------------------------------------------------------

  async _dispatchForTest(update) { return this.#dispatch(update); }

  async #dispatch(update) {
    this.emit("update", update);
    const type = update.type;

    if (type === "message") {
      this.emit("message", update);
      const text = update.message?.text ?? "";
      if (text.startsWith("/")) {
        const [head, ...rest] = text.slice(1).trim().split(/\s+/);
        const name = head.split("@")[0].toLowerCase();
        const handler = this.#commands.get(name);
        if (handler) await handler(update, rest);
      }
      return;
    }

    if (["member_joined", "member_left", "chat_joined", "chat_left", "comment", "mention", "follow"].includes(type)) {
      this.emit(type, update);
    }
  }
}
