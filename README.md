# @artoraa/client

Guide complet pour développeurs : [`docs/BOT-API.md`](docs/BOT-API.md).

SDK Node.js pour la plateforme ARTORA. Deux modules :

| Module | Pour qui | Accès |
|---|---|---|
| `ArtoraBot` | **Bots publics** (recommandé) | Jeton de bot officiel, compte bot dédié |
| `ArtoraClient` | Vos **outils personnels** | Couplage QR approuvé par le titulaire du compte |

Pour tout bot destiné à d'autres utilisateurs, utilisez `ArtoraBot`. Le client personnel donne accès à l'ensemble du compte, messages privés compris.

## Installation

```bash
npm install @artoraa/client
# ou depuis le dépôt :
git clone https://github.com/NoxCoreDev/ArtoraClient.git && cd ArtoraClient && npm install
```

Node.js 18 ou plus récent.

## Créer un bot officiel

1. Dans l'application : **Paramètres › Développeurs › Nouveau bot** (5 bots maximum par compte).
2. Copiez le jeton affiché **une seule fois** (`<id>:<secret>`).
3. Mettez-le dans une variable d'environnement, jamais dans le code :

```bash
export ARTORA_BOT_TOKEN="123:xxxxx"
```

En cas de fuite, régénérez le jeton depuis l'application : l'ancien cesse immédiatement de fonctionner.

## Démarrage rapide (interrogation longue)

```js
import { ArtoraBot } from "@artoraa/client";

const bot = new ArtoraBot({ token: process.env.ARTORA_BOT_TOKEN });

bot.command("ping", (u) => bot.reply(u, "pong 🏓"));
bot.command("aide", (u, args) => bot.reply(u, "Commandes : /ping, /aide"));
bot.on("member_joined", (u) => bot.sendMessage(u.chat.id, `Bienvenue ${u.user.display_name} !`));
bot.on("error", (e) => console.error(e.message));

await bot.setMyCommands([
  { command: "ping", description: "Tester le bot" },
  { command: "aide", description: "Afficher l'aide" },
]);
await bot.start(); // boucle getUpdates
```

Un bot ne démarre jamais une conversation : ce sont les membres qui lui écrivent ou l'ajoutent à un groupe.

## Webhook (Express)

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
  res.sendStatus(200);          // répondre en moins de 8 s
  bot.handleUpdate(req.body);   // traitement après la réponse
});
app.listen(3000);
```

Le webhook exige une URL `https` publique. Un bot en webhook ne peut pas utiliser `start()` en même temps (erreur 409).

## Événements

| Événement | Quand |
|---|---|
| `message` | Nouveau message dans une discussion du bot |
| `member_joined` / `member_left` | Arrivée ou départ dans un groupe du bot |
| `chat_joined` / `chat_left` | Le bot rejoint ou quitte une discussion |
| `comment` / `mention` | Commentaire sur une publication du bot, ou mention de `@pseudo_du_bot` |
| `follow` | Quelqu'un s'abonne au bot |
| `update` | Tout événement brut |
| `error` | Erreur d'API ou de réseau |

Les commandes (`/nom`) sont routées vers `bot.command(nom, handler)`. Les suffixes `@nom_du_bot` sont ignorés, et les arguments arrivent dans le second paramètre.

## Méthodes principales

```js
await bot.sendMessage(chatId, "Bonjour", { mentions: [userId] });
await bot.reply(update, "Réponse");                 // cite le message reçu
await bot.sendPhoto(chatId, base64Jpeg, { caption: "Image" });   // 8 Mo max
await bot.sendPoll(chatId, "Question ?", ["Oui", "Non"]);
await bot.editMessage(messageId, "Texte modifié");  // uniquement ses messages
await bot.deleteMessage(messageId);
await bot.setReaction(messageId, "👍");
await bot.getMessages(chatId, { limit: 20 });
await bot.getChatMembers(chatId);
await bot.removeMember(chatId, userId);             // bot administrateur du groupe
await bot.createPost({ post_type: "post", description: "Hello" });
await bot.sendComment(postId, "Merci !");
```

La liste complète des méthodes suit la doc de l'API bot ARTORA. Toute méthode non listée ici reste accessible via `bot.call("nomDeLaMethode", params)`.

## Erreurs et limites

Les erreurs lèvent `ArtoraApiError`, avec `code` (le code HTTP) et `description`.

| Code | Signification |
|---|---|
| 400 | Paramètre invalide, ou action refusée par la base |
| 401 | Jeton manquant ou invalide |
| 403 | Le bot n'a pas le droit (pas membre, pas administrateur, bloqué) |
| 404 | Discussion, message ou publication introuvable |
| 409 | Conflit (ex. `getUpdates` alors qu'un webhook est actif) |
| 429 | Limite anti-spam atteinte |

Le SDK retente automatiquement les 429 avec un backoff exponentiel (option `maxRetries`, 3 par défaut).

Limites de l'API : 60 messages par minute (20 par discussion), 120 commentaires par heure, 30 publications par jour. Un bot utilisé pour du spam, du harcèlement ou des contenus interdits peut être supprimé, et son propriétaire suspendu.

## ARTORA MD (bot complet)

Official bot with the `.` prefix (change with `ARTORA_PREFIX`), menus with the bot picture, and a channel link on every reply.

| Category | Commands |
|---|---|
| General | `.menu` (`.help`, `.list`, `.allmenu`), `.ping`, `.info`, `.myid`, `.owner`, `.channel`, `.afk reason` |
| Tools | `.start`, `.calc 2*(3+4)`, `.echo`, `.time`, `.upper`, `.lower`, `.reverse`, `.count`, `.poll Question \| A \| B` |
| Fun | `.ask question`, `.flip`, `.dice`, `.rate thing`, `.choose a \| b \| c` |
| Group | `.groupinfo`, `.tagall [message]` (group card + every member by @username), `.admins`, `.kick @user`, `.promote @user`, `.demote @user`, `.lock`, `.unlock`, `.del` (reply), `.pin` (reply), `.welcome on \| off`, `.warn @user`, `.resetwarn @user`, `.left` |
| Moderation | `.antilink on \| off`: 1st link = deleted + warning, 2nd = removed |

Group commands only work in groups. Admin commands need `ARTORA_ADMIN_IDS` or group admin status (cached for 60 s).

The menu image is downloaded from `ARTORA_MENU_IMAGE_URL` (default `https://files.catbox.moe/pcl6bp.jpg`), then `assets/artora-md.jpg`, then text only. It appears on every menu.

Every reply ends with the channel link `https://artora.xiven.online/c/artora_bots`. Inline buttons are not documented in the ARTORA bot API, so the link is text.

```bash
ARTORA_BOT_TOKEN=<token> ARTORA_ADMIN_IDS=<id1,id2> npm run bot:complet
```

To add a command:

```js
host.command({ name: "hello", category: "Tools", desc: "Say hello" }, (ctx) =>
  ctx.reply(`Hello ${ctx.sender.display_name}!`));
```

Options: `group: true` (groups only), `admin: true` (admins only), `owner: true` (owner only), `aliases: [...]`.

> This SDK has no account-linking by code: an official bot works only with its token.

## Client compte personnel (`ArtoraClient`)

```js
import { ArtoraClient } from "@artoraa/client";

const client = new ArtoraClient({ anonKey: process.env.ARTORA_ANON_KEY });
client.on("pairing", ({ qr, code }) => console.log("Code :", code));
client.on("messages.upsert", (m) => console.log(m.body));
await client.connect();
```

- Le couplage doit être approuvé depuis l'application du titulaire : **Paramètres › Appareils connectés › Connecter un appareil**.
- Ne demandez jamais à quelqu'un de scanner votre QR ou de saisir votre code. C'est la technique classique de vol de compte, et ces comptes sont suspendus.
- La session est enregistrée dans `artora-session.json` (permissions 600), ignoré par Git. Elle contient des jetons : ne la partagez pas.
- Vous pouvez déconnecter le client à tout moment depuis l'application.

## Tests

```bash
npm test
```

## Limites connues

- `sendMessage` du client personnel n'est pas encore implémenté : le schéma d'insertion de la table `messages` n'est pas documenté. Utilisez `ArtoraBot` pour envoyer des messages.
- Les champs exacts de certaines réponses (ex. `getChat`) sont ceux de la doc ; vérifiez-les sur un bot de test avant la production.

## Variables d'environnement

| Variable | Usage |
|---|---|
| `ARTORA_BOT_TOKEN` | Jeton du bot officiel |
| `WEBHOOK_SECRET` | Secret partagé pour vérifier les webhooks |
| `ARTORA_ANON_KEY` | Clé publique anon (client personnel uniquement) |

Voir `.env.example`.
