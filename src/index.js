import { EventEmitter } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const BASE = "https://aldkymxveywxzmmjbyqh.supabase.co";
const LINK = `${BASE}/functions/v1/device-link`;

const post = (body) =>
  fetch(LINK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

export class ArtoraClient extends EventEmitter {
  #sb = null;

  constructor({
    anonKey = process.env.ARTORA_ANON_KEY,
    deviceName = "@artora/client (Node.js)",
    sessionFile = "./artora-session.json",
  } = {}) {
    super();
    if (!anonKey) throw new Error("ARTORA_ANON_KEY manquante");
    this.anonKey = anonKey;
    this.deviceName = deviceName;
    this.sessionFile = sessionFile;
  }

  /** Événements : 'pairing', 'connection.update', 'messages.upsert', 'error' */
  async connect() {
    const session = (await this.#loadSession()) ?? (await this.#pair());
    await this.#start(session);
  }

  async disconnect() {
    await this.#sb?.removeAllChannels();
    await this.#sb?.auth.signOut({ scope: "local" });
    this.emit("connection.update", { status: "closed" });
  }

  async #pair() {
    const req = await post({ action: "create", kind: "client", device_name: this.deviceName });
    if (!req.ok) throw new Error("Création du couplage refusée");
    this.emit("pairing", { qr: req.qr, code: req.code_display, expires_at: req.expires_at });

    for (;;) {
      await new Promise((r) => setTimeout(r, req.poll_interval_ms ?? 2000));
      const p = await post({ action: "poll", id: req.id, secret: req.secret });
      if (p.status === "approved") return p.session;
      if (p.status !== "pending") throw new Error(`Couplage ${p.status}`);
    }
  }

  async #start(session) {
    this.#sb = createClient(BASE, this.anonKey, {
      auth: { persistSession: false, autoRefreshToken: true },
    });

    this.#sb.auth.onAuthStateChange(async (_event, s) => {
      if (s) await this.#saveSession({ access_token: s.access_token, refresh_token: s.refresh_token });
    });

    await this.#sb.auth.setSession(session);
    await this.#saveSession(session);

    this.#sb
      .channel("artora-client")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, ({ new: m }) =>
        this.emit("messages.upsert", m),
      )
      .subscribe((status) => this.emit("connection.update", { status }));
  }

  async #loadSession() {
    try {
      return JSON.parse(await readFile(this.sessionFile, "utf8"));
    } catch {
      return null;
    }
  }

  async #saveSession(s) {
    await writeFile(this.sessionFile, JSON.stringify(s), { mode: 0o600 });
  }
}

export default ArtoraClient;
