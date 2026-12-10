# Développer un bot ARTORA

Ce document décrit comment créer, configurer et publier un bot sur la plateforme ARTORA.

Sommaire :
1. Principes
2. Créer son bot
3. Installer le SDK `@artoraa/client`
4. Démarrage rapide
5. Recevoir des événements
6. Envoyer des messages et gérer un groupe
7. Publications et commentaires
8. Erreurs et limites de débit
9. Règles d'utilisation
10. Client de compte personnel (usage restreint)
11. Référence de l'API

---

## 1. Principes

- **Tous les bots publics utilisent le SDK officiel** `@artoraa/client`, avec le jeton de leur bot.
- Un bot a son propre compte, marqué « BOT », distinct de votre compte personnel.
- Un bot ne peut pas démarrer une conversation : ce sont les membres qui lui écrivent ou qui l'ajoutent à un groupe.
- Le bot n'a accès qu'à ce qu'il a reçu : messages de ses discussions, commentaires sur ses publications, et les actions autorisées pour son compte.

## 2. Créer son bot

1. Ouvrez l'application ARTORA : **Paramètres › Développeurs › Nouveau bot**.
2. Choisissez un nom. Le nom du compte se termine automatiquement par `bot`.
3. Copiez le jeton affiché. Il est au format `<identifiant>:<secret>`.

**Le jeton ne s'affiche qu'une seule fois.**

- Stockez-le dans une variable d'environnement ou un gestionnaire de secrets.
- Ne l'écrivez jamais dans le code, un dépôt Git, un message ou une capture d'écran.
- En cas de fuite : **Régénérer le jeton**. L'ancien cesse immédiatement de fonctionner et toutes les sessions du bot sont fermées.

Limite : 5 bots par compte.

## 3. Installer le SDK

```bash
npm install @artoraa/client
```

Node.js 18 ou plus récent est requis.

Variables d'environnement utilisées dans les exemples :

| Variable | Usage |
|---|---|
| `ARTORA_BOT_TOKEN` | Jeton de votre bot |
| `ARTORA_ADMIN_IDS` | Identifiants des administrateurs du bot, séparés par des virgules |
| `ARTORA_PREFIX` | Préfixe des commandes (par défaut `.`) |
| `WEBHOOK_SECRET` | Secret partagé pour vérifier les webhooks |

## 4. Démarrage rapide

```js
import { ArtoraBot } from "@artoraa/client";

const bot = new ArtoraBot({ token: process.env.ARTORA_BOT_TOKEN });

bot.command("ping", (u) => bot.reply(u, "pong 🏓"));

bot.on("error", (e) => console.error(e.message));
await bot.start();
```

Lancement :

```bash
ARTORA_BOT_TOKEN='votre_jeton' node bot.js
```

### Commandes

`bot.command(nom, handler)` associe une commande à une fonction. Le handler reçoit l'événement et les arguments :

```js
bot.command("salut", (u, args) => bot.reply(u, `Bonjour ${args.join(" ") || "à tous"} !`));
```

Le suffixe `@nom_du_bot` (par exemple `/salut@monbot`) est ignoré. Les commandes sont aussi déclarées dans l'application :

```js
await bot.setMyCommands([
  { command: "ping", description: "Tester le bot" },
  { command: "salut", description: "Dire bonjour" },
]);
```

## 5. Recevoir des événements

### Interrogation longue (recommandée)

`bot.start()` interroge l'API en continu. Aucun serveur public n'est nécessaire.

### Webhook

Pour un serveur HTTP public en `https` :

```js
import express from "express";
import { ArtoraBot } from "@artoraa/client";

const bot = new ArtoraBot({ token: process.env.ARTORA_BOT_TOKEN });
bot.command("ping", (u) => bot.reply(u, "pong"));

await bot.setWebhook("https://mon-domaine.exemple/artora", { secret_token: process.env.WEBHOOK_SECRET });

const app = express();
app.use(express.json({ limit: "1mb" }));
app.post("/artora", (req, res) => {
  if (req.get("x-artora-bot-secret") !== process.env.WEBHOOK_SECRET) return res.sendStatus(401);
  res.sendStatus(200);          // répondre en moins de 8 secondes
  bot.handleUpdate(req.body);   // traitement après la réponse
});
app.listen(3000);
```

Un bot en webhook ne peut pas utiliser `start()` en même temps (erreur 409).

### Types d'événements

| Événement SDK | Quand |
|---|---|
| `message` | Nouveau message dans une discussion du bot |
| `member_joined` / `member_left` | Arrivée ou départ dans un groupe du bot |
| `chat_joined` / `chat_left` | Le bot rejoint ou quitte une discussion |
| `comment` | Commentaire sur une publication du bot |
| `mention` | `@pseudo_du_bot` dans un commentaire |
| `follow` | Quelqu'un s'abonne au bot |
| `update` | Tout événement brut |
| `error` | Erreur d'API ou de réseau |

Un bot ne reçoit jamais ses propres messages ni ceux des autres bots.

## 6. Envoyer des messages et gérer un groupe

```js
await bot.sendMessage(chatId, "Bonjour", { mentions: [userId] });
await bot.reply(update, "Réponse citée");
await bot.sendPhoto(chatId, base64Jpeg, { caption: "Image" });   // 8 Mo max, JPEG/PNG/WebP
await bot.sendPoll(chatId, "Question ?", ["Oui", "Non"]);        // 2 à 12 options
await bot.editMessage(messageId, "Texte modifié");               // ses propres messages
await bot.deleteMessage(messageId);                              // ses messages, ou ceux des autres si admin
await bot.pinMessage(messageId);
await bot.setReaction(messageId, "👍");
await bot.getMessages(chatId, { limit: 20 });
```

Gestion de groupe (le bot doit être **administrateur** du groupe) :

```js
await bot.getChatMembers(chatId);
await bot.removeMember(chatId, userId);
await bot.setAdmin(chatId, userId, true);
await bot.setWritePolicy(chatId, "admins");   // ou "all"
await bot.leaveChat(chatId);
```

Pour qu'un bot modère un groupe, un administrateur doit d'abord le nommer administrateur.

## 7. Publications et commentaires

```js
await bot.createPost({ post_type: "post", description: "Bonjour" });   // ou "artwork" (titre obligatoire)
await bot.getPost(postId);
await bot.getComments(postId, { limit: 20 });
await bot.sendComment(postId, "Merci !", replyToCommentId);
await bot.deleteComment(commentId);
await bot.likePost(postId);
await bot.deletePost(postId);   // publications du bot uniquement
```

Limites : 30 publications par jour, 120 commentaires par heure.

## 8. Erreurs et limites de débit

Les erreurs lèvent `ArtoraApiError`, avec `code` et `description`.

| Code | Signification |
|---|---|
| 400 | Paramètre invalide, ou action refusée par la base |
| 401 | Jeton manquant ou invalide |
| 403 | Le bot n'a pas le droit (pas membre, pas administrateur, bloqué) |
| 404 | Discussion, message, publication ou méthode introuvable |
| 409 | Conflit (ex. `getUpdates` alors qu'un webhook est actif) |
| 413 / 415 | Image trop lourde (8 Mo max) / format non pris en charge |
| 429 | Limite de débit atteinte |

Le SDK retente automatiquement les réponses 429 avec un délai croissant (option `maxRetries`, 3 par défaut).

Limites :
- 60 messages par minute, dont 20 par discussion.
- 120 commentaires par heure.
- 30 publications par jour.

## 9. Règles d'utilisation

**Autorisé**
- Bots d'aide, de modération de groupe, de jeux, d'information, de publication automatique.
- Messages clairs sur l'identité du bot : le bot est toujours identifié comme tel.

**Interdit**
- Demander à quelqu'un de scanner un QR code ou de saisir un code, quelle que soit la raison. C'est la méthode la plus courante de vol de compte.
- Distribuer des codes de couplage, des sessions ou des jetons à d'autres personnes.
- Utiliser un bot pour relier, à travers lui, le compte d'une autre personne à une application ou à un client tiers.
- Spam, harcèlement, arnaque, contenus interdits, usurpation d'identité.
- Contourner les limites de débit ou les vérifications de l'API.

**Sanctions**
Un bot qui enfreint ces règles est supprimé. Son propriétaire peut être suspendu. Les comptes concernés par une prise de contrôle sont protégés et leur titulaire est prévenu.

**Signalement**
Chaque bot a un bouton **Signaler** dans l'application. Un bot signalé est suspendu le temps de la revue.

## 10. Client de compte personnel (usage restreint)

`@artoraa/client` expose aussi `ArtoraClient`. Il permet à une personne de connecter **ses propres outils à son propre compte**.

```js
import { ArtoraClient } from "@artoraa/client";

const client = new ArtoraClient({ anonKey: process.env.ARTORA_ANON_KEY });
client.on("pairing", ({ code }) => console.log("Code à saisir dans l'application :", code));
client.on("messages.upsert", (m) => console.log(m.body));
await client.connect();
```

Conditions :
- Le couplage doit être **approuvé par le titulaire du compte**, depuis son téléphone : **Paramètres › Appareils connectés › Connecter un appareil**.
- Chaque couplage déclenche une alerte de sécurité sur le compte.
- Le client ne doit **pas** servir à administrer un bot public, ni à agir au nom d'un autre utilisateur.
- La session est enregistrée dans un fichier local (`artora-session.json`, permissions 600). Ne la partagez pas, ne la versionnez pas.
- Le titulaire peut déconnecter le client à tout moment depuis l'application.

## 11. Référence de l'API

Point d'entrée : `https://aldkymxveywxzmmjbyqh.supabase.co/functions/v1/bot-api/<méthode>`

En-tête : `Authorization: Bot <jeton>`

Réponse en succès : `{ "ok": true, "result": ... }`
Réponse en erreur : `{ "ok": false, "error_code": 403, "description": "..." }`

Méthodes principales :

| Méthode | Paramètres |
|---|---|
| `getMe` | — |
| `getSession` | — (session dédiée, réservée aux intégrations avancées) |
| `setMyCommands` | `commands: [{command, description}]` (50 max) |
| `getUpdates` | `offset?`, `limit?` (1-100), `timeout?` (0-25) |
| `setWebhook` | `url`, `secret_token?`, `drop_pending_updates?` |
| `deleteWebhook` / `getWebhookInfo` | — |
| `getUser` | `user_id` ou `username` |
| `sendMessage` | `chat_id`, `text` (2 000 car.), `reply_to?`, `mentions?` |
| `sendPhoto` | `chat_id`, `photo_base64`, `caption?`, `reply_to?` |
| `sendSticker` | `chat_id`, `sticker_path`, `reply_to?` |
| `sendPoll` | `chat_id`, `question`, `options` (2-12), `multiple?` |
| `editMessage` | `message_id`, `text` |
| `deleteMessage` | `message_id` |
| `pinMessage` | `message_id`, `pinned?` |
| `setReaction` | `message_id`, `emoji` (`null` pour retirer) |
| `markRead` | `chat_id` |
| `getMessages` | `chat_id`, `limit?`, `before?` |
| `getFileUrl` | `path`, `bucket?` |
| `getChats` / `getChat` | `chat_id` |
| `getChatMembers` | `chat_id` |
| `removeMember` | `chat_id`, `user_id` (admin du groupe) |
| `setAdmin` | `chat_id`, `user_id`, `admin?` (admin du groupe) |
| `setWritePolicy` | `chat_id`, `policy` (`all` / `admins`) |
| `joinGroup` | `invite_code` |
| `leaveChat` | `chat_id` |
| `createPost` | `post_type` (`post` / `artwork`), `title?`, `description?`, `images_base64?`, `visibility?`, `comments_enabled?` |
| `deletePost` / `getPost` | `post_id` |
| `getComments` | `post_id`, `limit?` |
| `sendComment` | `post_id`, `text` (1 000 car.), `reply_to?` |
| `deleteComment` | `comment_id` |
| `likePost` | `post_id`, `liked?` |

Pour les identifiants : `chat_id`, `message_id`, `post_id`, `comment_id` et `user_id` sont des UUID.
