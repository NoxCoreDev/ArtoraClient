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
  #middlewares = [];
  #running = false;
  #offset = 0;
  #abortController = null;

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

  /**
   * Ajoute un middleware exécuté avant le routage des événements.
   * Un middleware reçoit (update, next), comme dans les frameworks bot modernes.
   */
  use(middleware) {
    if (typeof middleware !== "function") throw new TypeError("Le middleware doit être une fonction");
    this.#middlewares.push(middleware);
    return this;
  }

  /** Installe un plugin : plugin(bot), ou plugin({ bot }). */
  plugin(plugin) {
    if (typeof plugin !== "function") throw new TypeError("Le plugin doit être une fonction");
    const result = plugin(this);
    return result === undefined ? this : result;
  }

  /** bot.command('aide', async (update, args) => { ... }) */
  command(name, handler) {
    if (!name || typeof handler !== "function") throw new TypeError("Nom et handler de commande requis");
    this.#commands.set(name.toLowerCase(), handler);
    return this;
  }

  onMessage(handler) { return this.on("message", handler); }
  onCommand(name, handler) { return this.command(name, handler); }

  /** Façade d’événements pratique pour les intégrations inspirées de Baileys. */
  get ev() { return this; }

  // ---- Réception par interrogation longue ------------------------------

  /** Démarre la boucle getUpdates. Incompatible avec un webhook actif (erreur 409). */
  async start({ limit = 50, timeout = 25, retryDelay = 3000, signal } = {}) {
    if (this.#running) return;
    this.#running = true;
    this.#abortController = new AbortController();
    if (signal) {
      if (signal.aborted) this.stop();
      else signal.addEventListener("abort", () => this.stop(), { once: true });
    }
    while (this.#running) {
      try {
        const updates = await this.call("getUpdates", { offset: this.#offset, limit, timeout });
        for (const u of updates) {
          this.#offset = u.update_id + 1;
          await this.#dispatch(u).catch((e) => this.emit("error", e));
        }
      } catch (e) {
        this.emit("error", e);
        if (this.#running) await sleep(retryDelay);
      }
    }
    this.#abortController = null;
  }

  stop() {
    this.#running = false;
    this.#abortController?.abort();
    this.emit("connection.update", { status: "closed" });
  }

  // ---- Méthodes raccourcies --------------------------------------------

  sendMessage(chat_id, text, extra = {}) {
    return this.call("sendMessage", { chat_id, text, ...extra });
  }
  sendText(chat_id, text, extra = {}) { return this.sendMessage(chat_id, text, extra); }
  sendPhoto(chat_id, photo_base64, extra = {}) {
    return this.call("sendPhoto", { chat_id, photo_base64, ...extra });
  }
  sendPhoto(chat_id, photo_base64, extra = {}) {
    return this.call("sendPhoto", { chat_id, photo_base64, ...extra });
  }
  sendVideo(chat_id, video_base64, extra = {}) {
    return this.call("sendVideo", { chat_id, video_base64, ...extra });
  }
  sendAudio(chat_id, audio_base64, extra = {}) {
    return this.call("sendAudio", { chat_id, audio_base64, ...extra });
  }
  sendVoice(chat_id, voice_base64, extra = {}) {
    return this.call("sendVoice", { chat_id, voice_base64, ...extra });
  }
  sendDocument(chat_id, document_base64, extra = {}) {
    return this.call("sendDocument", { chat_id, document_base64, ...extra });
  }
  sendSticker(chat_id, sticker_base64, extra = {}) {
    return this.call("sendSticker", { chat_id, sticker_base64, ...extra });
  }
  sendAnimation(chat_id, animation_base64, extra = {}) {
    return this.call("sendAnimation", { chat_id, animation_base64, ...extra });
  }
  sendContact(chat_id, contact, extra = {}) {
    return this.call("sendContact", { chat_id, contact, ...extra });
  }
  sendLocation(chat_id, latitude, longitude, extra = {}) {
    return this.call("sendLocation", { chat_id, latitude, longitude, ...extra });
  }
  sendVenue(chat_id, venue, extra = {}) { return this.call("sendVenue", { chat_id, venue, ...extra }); }
  sendPoll(chat_id, question, options, extra = {}) {
    return this.call("sendPoll", { chat_id, question, options, ...extra });
  }
  sendQuiz(chat_id, question, options, correct_option, extra = {}) {
    return this.sendPoll(chat_id, question, options, { ...extra, quiz: true, correct_option });
  }
  sendButtons(chat_id, text, buttons, extra = {}) {
    return this.call("sendButtons", { chat_id, text, buttons, ...extra });
  }
  sendList(chat_id, text, sections, extra = {}) {
    return this.call("sendList", { chat_id, text, sections, ...extra });
  }
  sendTemplate(chat_id, template, extra = {}) {
    return this.call("sendTemplate", { chat_id, template, ...extra });
  }
  sendCarousel(chat_id, cards, extra = {}) {
    return this.call("sendCarousel", { chat_id, cards, ...extra });
  }
  sendMedia(chat_id, media, extra = {}) {
    if (!media?.type || media.data === undefined) throw new TypeError("media.type et media.data sont requis");
    return this.call("sendMedia", { chat_id, ...media, ...extra });
  }
  forwardMessage(chat_id, from_chat_id, message_id, extra = {}) {
    return this.call("forwardMessage", { chat_id, from_chat_id, message_id, ...extra });
  }
  copyMessage(chat_id, from_chat_id, message_id, extra = {}) {
    return this.call("copyMessage", { chat_id, from_chat_id, message_id, ...extra });
  }
  editMessage(message_id, text) { return this.call("editMessage", { message_id, text }); }
  deleteMessage(message_id) { return this.call("deleteMessage", { message_id }); }
  pinMessage(message_id, pinned = true) { return this.call("pinMessage", { message_id, pinned }); }
  unpinMessage(message_id) { return this.pinMessage(message_id, false); }
  setReaction(message_id, emoji) { return this.call("setReaction", { message_id, emoji }); }
  react(message_id, emoji) { return this.setReaction(message_id, emoji); }
  markRead(chat_id) { return this.call("markRead", { chat_id }); }
  markUnread(chat_id) { return this.call("markUnread", { chat_id }); }
  getMessage(message_id) { return this.call("getMessage", { message_id }); }
  getMessageHistory(chat_id, opts = {}) { return this.getMessages(chat_id, opts); }
  sendChatAction(chat_id, action) { return this.call("sendChatAction", { chat_id, action }); }
  sendTyping(chat_id) { return this.sendChatAction(chat_id, "typing"); }
  sendRecording(chat_id) { return this.sendChatAction(chat_id, "recording"); }
  sendUploading(chat_id) { return this.sendChatAction(chat_id, "uploading"); }
  setPresence(chat_id, presence) { return this.call("setPresence", { chat_id, presence }); }
  getMessages(chat_id, opts = {}) { return this.call("getMessages", { chat_id, ...opts }); }
  getFileUrl(path, bucket) { return this.call("getFileUrl", { path, bucket }); }
  getFile(file_id) { return this.call("getFile", { file_id }); }
  downloadFile(file_id, extra = {}) { return this.call("downloadFile", { file_id, ...extra }); }
  uploadFile(file, extra = {}) { return this.call("uploadFile", { file, ...extra }); }
  deleteFile(file_id) { return this.call("deleteFile", { file_id }); }

  getChats() { return this.call("getChats"); }
  getChat(chat_id) { return this.call("getChat", { chat_id }); }
  createGroup(title, members = [], extra = {}) { return this.call("createGroup", { title, members, ...extra }); }
  setChatTitle(chat_id, title) { return this.call("setChatTitle", { chat_id, title }); }
  setChatDescription(chat_id, description) { return this.call("setChatDescription", { chat_id, description }); }
  setChatPhoto(chat_id, photo_base64) { return this.call("setChatPhoto", { chat_id, photo_base64 }); }
  deleteChatPhoto(chat_id) { return this.call("deleteChatPhoto", { chat_id }); }
  getChatMembers(chat_id) { return this.call("getChatMembers", { chat_id }); }
  addMembers(chat_id, user_ids) { return this.call("addMembers", { chat_id, user_ids }); }
  removeMembers(chat_id, user_ids) { return this.call("removeMembers", { chat_id, user_ids }); }
  removeMember(chat_id, user_id) { return this.call("removeMember", { chat_id, user_id }); }
  setAdmin(chat_id, user_id, admin = true) { return this.call("setAdmin", { chat_id, user_id, admin }); }
  promoteMember(chat_id, user_id) { return this.setAdmin(chat_id, user_id, true); }
  demoteMember(chat_id, user_id) { return this.setAdmin(chat_id, user_id, false); }
  setWritePolicy(chat_id, policy) { return this.call("setWritePolicy", { chat_id, policy }); }
  setChatPermissions(chat_id, permissions) { return this.call("setChatPermissions", { chat_id, permissions }); }
  getInviteLink(chat_id) { return this.call("getInviteLink", { chat_id }); }
  revokeInviteLink(chat_id) { return this.call("revokeInviteLink", { chat_id }); }
  approveJoinRequest(chat_id, user_id) { return this.call("approveJoinRequest", { chat_id, user_id }); }
  rejectJoinRequest(chat_id, user_id) { return this.call("rejectJoinRequest", { chat_id, user_id }); }
  muteChat(chat_id, until = null) { return this.call("muteChat", { chat_id, until }); }
  unmuteChat(chat_id) { return this.muteChat(chat_id, null); }
  joinGroup(invite_code) { return this.call("joinGroup", { invite_code }); }
  leaveChat(chat_id) { return this.call("leaveChat", { chat_id }); }

  getProfile(user_id) { return this.call("getProfile", { user_id }); }
  getProfilePhoto(user_id) { return this.call("getProfilePhoto", { user_id }); }
  setMyName(name) { return this.call("setMyName", { name }); }
  setMyBio(bio) { return this.call("setMyBio", { bio }); }
  setMyPhoto(photo_base64) { return this.call("setMyPhoto", { photo_base64 }); }
  updatePresence(chat_id, presence) { return this.setPresence(chat_id, presence); }
  getPresence(user_id) { return this.call("getPresence", { user_id }); }
  sendStatus(status, extra = {}) { return this.call("sendStatus", { status, ...extra }); }
  getStatuses() { return this.call("getStatuses"); }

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
    let index = -1;
    const run = async (position) => {
      if (position <= index) throw new Error("next() appelé plusieurs fois");
      index = position;
      const middleware = this.#middlewares[position];
      if (middleware) return middleware(update, () => run(position + 1));
      return this.#route(update);
    };
    await run(0);
  }

  async #route(update) {
    const type = update.type;

    if (type === "message") {
      this.emit("message", update);
      this.emit("messages.upsert", { messages: [update.message ?? update], type: "notify" });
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

    const aliases = {
      member_joined: "group.participants.update",
      member_left: "group.participants.update",
      chat_joined: "chats.upsert",
      chat_left: "chats.update",
    };
    if (aliases[type]) this.emit(aliases[type], update);
  }
}
