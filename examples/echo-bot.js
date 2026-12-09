import qrcode from "qrcode-terminal";
import { ArtoraClient } from "../src/index.js";

const client = new ArtoraClient();

client.on("pairing", ({ qr, code }) => {
  qrcode.generate(qr, { small: true });
  console.log("Ou saisissez le code dans l'app :", code);
});

client.on("messages.upsert", (m) => {
  console.log("Message reçu :", m.conversation_id, m.body);
});

client.on("connection.update", (u) => console.log("État :", u.status));
client.on("error", (e) => console.error("Erreur :", e.message));

await client.connect();
