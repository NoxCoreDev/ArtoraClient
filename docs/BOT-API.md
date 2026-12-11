API des bots ARTORA
Ce document s'adresse aux développeurs qui veulent créer des bots pour ARTORA (assistants, jeux, modération de groupes, publication automatique…) ou une bibliothèque cliente (Node.js, Python…).

Adresse de l'API : https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/bot-api
Couplage d'appareils : https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/device-link
Clé publique Supabase (anon) : voir lib/config/env.dart (valeur publique, protégée par les règles RLS)
1. Deux modèles de bots
Bot officiel (recommandé)	Client sur un compte personnel (« MD »)
Identité	Compte à part, nom finissant par bot, étiquette BOT	Le compte de la personne, sans étiquette
Création	Application › Paramètres › Développeurs › Nouveau bot	Couplage par QR code ou code à 8 caractères
Accès	Jeton secret Authorization: Bot <jeton>	Session Supabase de la personne
Peut démarrer une conversation	Non	Oui (comme la personne)
Révocation	Régénérer le jeton ou supprimer le bot	Paramètres › Appareils connectés › Déconnecter
Le modèle « MD » donne un accès complet au compte (messages privés compris). À n'utiliser que pour ses propres outils. Pour tout bot destiné au public, utilisez un bot officiel.

2. Bot officiel
2.1 Créer le bot et obtenir le jeton
Dans l'application : Paramètres › Développeurs › Nouveau bot. Le jeton est affiché une seule fois (format <identifiant_du_bot>:<secret>). En cas de fuite : Générer un nouveau jeton (l'ancien cesse immédiatement de fonctionner et toutes les sessions du bot sont fermées).

Limite : 5 bots par compte.

2.2 Appeler l'API
POST https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/bot-api/<méthode>
Authorization: Bot <jeton>
Content-Type: application/json

{ ...paramètres }
Variante : POST …/bot-api avec { "method": "<méthode>", ...paramètres } (ou "params": {…}).

Réponse en cas de succès :

{ "ok": true, "result": … }
En cas d'erreur (le code HTTP est identique à error_code) :

{ "ok": false, "error_code": 403, "description": "Action non autorisée pour ce bot" }
Code	Signification
400	Paramètre manquant ou invalide, action refusée par la base
401	Jeton manquant ou invalide
403	Le bot n'a pas le droit (pas membre, pas administrateur, bloqué…)
404	Méthode, discussion, message ou publication introuvable
409	Conflit (ex. getUpdates alors qu'un webhook est actif)
413 / 415	Image trop lourde (8 Mo max) / format non pris en charge (JPEG, PNG, WebP)
429	Limite anti-spam atteinte
Toutes les actions sont exécutées avec la session du bot : les règles de la base (RLS, groupes en lecture seule, blocages…) s'appliquent exactement comme pour un membre.

2.3 Recevoir les événements
Trois modes au choix.

a) Interrogation longue — getUpdates (le plus simple ; aucun serveur public nécessaire)

POST …/getUpdates
{ "offset": 0, "limit": 50, "timeout": 25 }
Renvoie les événements dont update_id >= offset.
Appelez ensuite avec offset = dernier update_id + 1 : les événements précédents sont supprimés.
timeout (0 à 25 s) : la requête attend un nouvel événement avant de répondre.
Indisponible si un webhook est configuré (erreur 409).
b) Webhook — setWebhook

POST …/setWebhook
{ "url": "https://monbot.exemple.com/artora", "secret_token": "un-secret-long", "drop_pending_updates": false }
ARTORA envoie chaque événement en POST JSON à l'adresse (https obligatoire, pas d'adresse locale ou privée).
En-têtes : Content-Type: application/json, User-Agent: ARTORA-Bot-Webhook/1.0, X-Artora-Bot-Secret: <secret_token> (si défini — vérifiez-le).
Répondez 2xx en moins de 8 secondes. Sinon l'événement est remis en file (5 tentatives au maximum) ; il est retenté au prochain événement ou au prochain setWebhook.
getWebhookInfo : adresse, nombre d'événements en attente, dernière erreur. deleteWebhook pour revenir à getUpdates.
c) Temps réel (WebSocket)

getSession renvoie une session Supabase dédiée au bot. Avec @supabase/supabase-js, abonnez-vous aux insertions de la table bot_updates filtrées sur l'identifiant du bot :

import { createClient } from "@supabase/supabase-js";

const s = await call("getSession");
const sb = createClient(s.supabase_url, s.anon_key);
await sb.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });

sb.channel("bot")
  .on("postgres_changes",
      { event: "INSERT", schema: "public", table: "bot_updates", filter: s.realtime.filter },
      ({ new: u }) => handle({ update_id: u.id, type: u.type, ...u.payload }))
  .subscribe();
Les événements reçus en temps réel restent aussi disponibles pour getUpdates (pensez à les acquitter avec offset si vous combinez les deux).

2.4 Format des événements
Chaque événement contient update_id, type, created_at, puis les champs propres au type.

message — message dans une discussion du bot (privée ou groupe). Les commandes (/menu, /aide) arrivent comme des messages dont le texte commence par /.

{
  "update_id": 42,
  "type": "message",
  "created_at": "2026-12-09T10:00:00Z",
  "message": {
    "id": "uuid", "conversation_id": "uuid", "text": "/aide",
    "image_path": null, "sticker_path": null, "audio_path": null, "audio_duration_ms": null,
    "reply_to": null, "kind": "user", "mentions": [], "mentions_me": false,
    "created_at": "2026-12-09T10:00:00Z"
  },
  "chat": { "id": "uuid", "type": "private", "title": null },
  "from": { "id": "uuid", "username": "jean", "display_name": "Jean", "is_bot": false, "is_verified": false }
}
kind : user (message) ou poll (sondage).
Images, vocaux : utilisez getFileUrl avec image_path / audio_path (lien valable 1 h).
Le bot ne reçoit ni ses propres messages, ni ceux des autres bots (pas de boucle).
Type	Quand	Champs
message	Nouveau message	message, chat, from
chat_joined	Le bot rejoint une discussion	chat, by
chat_left	Le bot quitte / est retiré	chat, by
member_joined	Un membre arrive dans un groupe du bot	chat, user
member_left	Un membre part	chat, user
comment	Commentaire sur une publication du bot	comment, from
mention	@pseudo_du_bot dans un commentaire	comment, from
follow	Quelqu'un s'abonne au bot	from
Au plus 1 000 événements sont conservés en attente par bot (les plus anciens sont retirés).

2.5 Méthodes
Identifiants : chat_id = identifiant de discussion, message_id, post_id, comment_id, user_id (UUID).

Bot

Méthode	Paramètres	Résultat
getMe	—	profil du bot + commandes
getSession	—	session Supabase dédiée (access_token, refresh_token, supabase_url, anon_key, realtime.filter)
setMyCommands	commands: [{command, description}] (50 max, command : a-z0-9_, 32 car.)	true
getMyCommands / deleteMyCommands	—	liste / true
getUpdates	offset?, limit? (1-100), timeout? (0-25)	liste d'événements
setWebhook	url, secret_token? (8+ car.), drop_pending_updates?	true
deleteWebhook	drop_pending_updates?	true
getWebhookInfo	—	{url, pending_update_count, last_error, last_error_at}
getUser	user_id ou username	profil public
Les commandes déclarées apparaissent dans l'application : bouton Menu du bot dans la discussion privée et suggestions quand on tape /.

Messages

Méthode	Paramètres
sendMessage	chat_id, text (2 000 car.), reply_to?, mentions?: [user_id]
sendPhoto	chat_id, photo_base64 (JPEG/PNG/WebP, 8 Mo), caption?, reply_to?
sendSticker	chat_id, sticker_path (chemin d'un sticker existant), reply_to?
sendPoll	chat_id, question, options (2 à 12), multiple?
editMessage	message_id, text (messages du bot uniquement)
deleteMessage	message_id (les siens ; ceux des autres si le bot est administrateur du groupe)
pinMessage	message_id, pinned? (défaut true)
setReaction	message_id, emoji (null pour retirer)
markRead	chat_id
getMessages	chat_id, limit? (1-100), before? (date ISO)
getFileUrl	path, bucket? (messages par défaut, ou stickers)
Discussions et groupes

Méthode	Paramètres	Condition
getChats	—	—
getChat	chat_id	membre
getChatMembers	chat_id	membre
removeMember	chat_id, user_id	bot administrateur
setAdmin	chat_id, user_id, admin?	bot administrateur
setWritePolicy	chat_id, policy (all / admins)	bot administrateur
joinGroup	invite_code	lien d'invitation valide
leaveChat	chat_id	membre
Pour qu'un bot modère un groupe, un administrateur doit d'abord le nommer administrateur.

Publications et commentaires

Méthode	Paramètres
createPost	post_type (post ou artwork), title (obligatoire pour une œuvre), description?, images_base64? (10 max), category?, visibility? (public / followers), comments_enabled?
deletePost	post_id (publications du bot)
getPost	post_id
getComments	post_id, limit?
sendComment	post_id, text (1 000 car.), reply_to? (commentaire parent)
deleteComment	comment_id (les siens, ou sur ses publications)
likePost	post_id, liked? (défaut true)
2.6 Règles et limites
Un bot ne démarre pas de conversation : c'est aux membres de lui écrire ou de l'ajouter à un groupe.
Un bot ne peut ni ajouter de membres, ni s'abonner à des comptes.
60 messages / minute (dont 20 par discussion), 120 commentaires / heure, 30 publications / jour (erreur 429 au-delà).
Les blocages entre membres s'appliquent aux bots.
Un bot utilisé pour du spam, du harcèlement ou des contenus interdits peut être supprimé, et son propriétaire suspendu.
2.7 Exemple complet (Node.js 18+, sans dépendance)
const API = "https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/bot-api";
const TOKEN = process.env.ARTORA_BOT_TOKEN;

async function call(method, params = {}) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${data.error_code} ${data.description}`);
  return data.result;
}

const commands = {
  aide: async (u) => call("sendMessage", { chat_id: u.chat.id, text: "Commandes : /aide, /ping", reply_to: u.message.id }),
  ping: async (u) => call("sendMessage", { chat_id: u.chat.id, text: "pong 🏓" }),
};

await call("setMyCommands", { commands: [
  { command: "aide", description: "Afficher l'aide" },
  { command: "ping", description: "Tester le bot" },
]});

let offset = 0;
for (;;) {
  try {
    const updates = await call("getUpdates", { offset, timeout: 25 });
    for (const u of updates) {
      offset = u.update_id + 1;
      if (u.type === "message" && u.message.text?.startsWith("/")) {
        const name = u.message.text.slice(1).split(/[\s@]/)[0].toLowerCase();
        await commands[name]?.(u);
      } else if (u.type === "member_joined") {
        await call("sendMessage", { chat_id: u.chat.id, text: `Bienvenue ${u.user.display_name} ! 🎨` });
      }
    }
  } catch (e) {
    console.error(e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
2.8 Exemple webhook (Express)
import express from "express";
const app = express();
app.use(express.json({ limit: "1mb" }));

app.post("/artora", async (req, res) => {
  if (req.get("x-artora-bot-secret") !== process.env.WEBHOOK_SECRET) return res.sendStatus(401);
  res.sendStatus(200);           // répondre vite, traiter ensuite
  const u = req.body;
  if (u.type === "message" && u.message.text === "/ping") {
    await call("sendMessage", { chat_id: u.chat.id, text: "pong" });
  }
});
app.listen(3000);
3. Client sur un compte personnel (« MD »)
Un programme peut se connecter au compte d'une personne comme un appareil connecté, à la manière des bots « multi-device ». La personne garde le contrôle : chaque couplage doit être approuvé depuis son téléphone, déclenche une alerte de sécurité, et apparaît dans Paramètres › Appareils connectés.

3.1 Couplage
Créer la demande (sans authentification) :
POST https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/device-link
{ "action": "create", "kind": "client", "device_name": "MonBot (Node.js)" }
Réponse :

{ "ok": true, "id": "uuid", "secret": "…", "code": "ABCDEFGH", "code_display": "ABCD-EFGH",
  "qr": "artora-link:1:<id>:<secret>", "expires_at": "…", "poll_interval_ms": 2000 }
Afficher le QR (contenu du champ qr, par ex. avec qrcode-terminal) ou le code code_display. Sur le téléphone : Paramètres › Appareils connectés › Connecter un appareil, puis scanner ou saisir le code. Pour un client tiers, l'application affiche un avertissement et demande une confirmation explicite.

Interroger toutes les 2 secondes :

POST …/device-link
{ "action": "poll", "id": "<id>", "secret": "<secret>" }
pending : en attente · rejected : refusé · expired : expiré (3 minutes) · consumed : déjà utilisé
approved : la réponse contient session.access_token et session.refresh_token (une seule fois)
Utiliser la session avec supabase-js (auth.setSession) : mêmes droits que l'application (tables messages, conversations, artworks, comments, fonctions create_direct_conversation, group_*…). Conservez le refresh_token de façon sécurisée pour rester connecté.
3.2 Exemple
import { createClient } from "@supabase/supabase-js";
import qrcode from "qrcode-terminal";

const BASE = "https://aldkymxveywxzmmjbyqh.supabase.co";
const ANON = "<clé anon publique>";
const link = (body) => fetch(`${BASE}/functions/v1/device-link`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}).then((r) => r.json());

const req = await link({ action: "create", kind: "client", device_name: "MonBot (Node.js)" });
qrcode.generate(req.qr, { small: true });
console.log("Ou saisissez le code :", req.code_display);

let session;
while (!session) {
  await new Promise((r) => setTimeout(r, 2000));
  const p = await link({ action: "poll", id: req.id, secret: req.secret });
  if (p.status === "approved") session = p.session;
  else if (p.status !== "pending") throw new Error(`Couplage ${p.status}`);
}

const sb = createClient(BASE, ANON);
await sb.auth.setSession(session);

sb.channel("msgs")
  .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, ({ new: m }) => {
    console.log("Nouveau message", m.conversation_id, m.body);
  })
  .subscribe();
3.3 Sécurité
La personne peut déconnecter le client à tout moment ; le jeton d'accès déjà émis reste valable jusqu'à son expiration (1 heure au plus), puis le client ne peut plus se rafraîchir.
Ne demandez jamais à quelqu'un de scanner votre QR ou de saisir votre code : c'est la technique classique de vol de compte. Les comptes qui le font sont suspendus.
Limite : 12 demandes de couplage par adresse IP toutes les 10 minutes.
4. Installation côté serveur (pour l'équipe ARTORA)
Migrations : supabase/migrations/0047_devices_and_bots.sql, 0048_bot_sessions_revoke.sql, 0049_bot_requeue.sql. Fonctions Edge (vérification JWT désactivée, chacune vérifie elle-même l'authentification) : device-link, bot-manage, bot-api, bot-dispatch.

Aucune variable d'environnement supplémentaire : les fonctions utilisent SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY, fournies automatiquement par Supabase.