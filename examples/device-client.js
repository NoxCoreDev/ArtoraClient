// Client « compte personnel » : à réserver à vos propres outils.
// Chaque couplage doit être approuvé depuis le téléphone du titulaire du compte.
import qrcode from "qrcode-terminal";
import { ArtoraClient } from "../src/index.js";

const client = new ArtoraClient({ anonKey: process.env.ARTORA_ANON_KEY });
client.on("pairing", ({ qr, code }) => {
  qrcode.generate(qr, { small: true });
  console.log("Ou saisissez le code dans l'app :", code);
});
client.on("messages.upsert", (m) => console.log("Message :", m.conversation_id, m.body));
client.on("error", (e) => console.error("[client]", e.message));
await client.connect();
