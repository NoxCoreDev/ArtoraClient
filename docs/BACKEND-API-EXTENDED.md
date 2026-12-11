# Contrat étendu `bot-api` ARTORA

Ce document complète `BACKEND-SPEC.md`. Toutes les routes utilisent `POST /functions/v1/bot-api/<method>` avec `Authorization: Bot <token>` et renvoient `{ ok, result }` ou `{ ok: false, error_code, description }`.

Le serveur reste l'autorité pour les permissions, limites, validation des fichiers, anti-abus et visibilité des données.

## Messages et médias

| Méthode | Payload minimal | Résultat |
|---|---|---|
| `sendMessage` | `chat_id`, `text`, `reply_to?`, `mentions?`, `entities?` | message |
| `sendPhoto` | `chat_id`, `photo_base64`, `caption?`, `reply_to?` | message |
| `sendVideo` | `chat_id`, `video_base64`, `caption?`, `duration?`, `reply_to?` | message |
| `sendAudio` | `chat_id`, `audio_base64`, `caption?`, `duration?`, `reply_to?` | message |
| `sendVoice` | `chat_id`, `voice_base64`, `duration?`, `reply_to?` | message |
| `sendDocument` | `chat_id`, `document_base64`, `filename?`, `caption?`, `reply_to?` | message |
| `sendSticker` | `chat_id`, `sticker_base64`, `reply_to?` | message |
| `sendAnimation` | `chat_id`, `animation_base64`, `caption?`, `reply_to?` | message |
| `sendContact` | `chat_id`, `contact`, `reply_to?` | message |
| `sendLocation` | `chat_id`, `latitude`, `longitude`, `title?`, `reply_to?` | message |
| `sendVenue` | `chat_id`, `venue`, `reply_to?` | message |
| `sendMedia` | `chat_id`, `type`, `data`, options | message |
| `sendPoll` | `chat_id`, `question`, `options`, `multiple?`, `quiz?`, `correct_option?` | message |
| `sendButtons` | `chat_id`, `text`, `buttons`, options | message |
| `sendList` | `chat_id`, `text`, `sections`, options | message |
| `sendTemplate` | `chat_id`, `template`, options | message |
| `sendCarousel` | `chat_id`, `cards`, options | message |

Les messages doivent renvoyer un identifiant stable, le chat, l'auteur, la date, le type, le contenu et les métadonnées de réponse/mention.

## Actions sur les messages

- `editMessage`: `message_id`, `text`, `entities?`.
- `deleteMessage`: `message_id`, `for_everyone?`.
- `forwardMessage`: `chat_id`, `from_chat_id`, `message_id`, `caption?`.
- `copyMessage`: `chat_id`, `from_chat_id`, `message_id`, `caption?`.
- `pinMessage`: `message_id`, `pinned?`, `notify?`.
- `setReaction`: `message_id`, `emoji` ou `null` pour retirer.
- `markRead`: `chat_id`, `message_ids?`.
- `markUnread`: `chat_id`.
- `getMessage`: `message_id`.
- `getMessages`: `chat_id`, `limit?`, `before?`, `after?`.
- `getMessageHistory`: alias serveur de `getMessages`.

## Fichiers

- `uploadFile`: `file`, `filename?`, `mime_type?`, `purpose?`.
- `getFile`: `file_id`.
- `getFileUrl`: `path`, `bucket?`, `expires_in?`.
- `downloadFile`: `file_id`, `format?`.
- `deleteFile`: `file_id`.

Les uploads doivent être plafonnés par type et taille, contrôlés MIME côté serveur et stockés dans un bucket privé. Les URL doivent être signées et à durée limitée.

## Chats et groupes

- `getChats`, `getChat`: lecture des conversations accessibles au bot.
- `createGroup`: `title`, `members`, `description?`, `photo?`.
- `getChatMembers`: `chat_id`, `limit?`, `cursor?`.
- `addMembers`: `chat_id`, `user_ids`.
- `removeMembers`: `chat_id`, `user_ids`.
- `removeMember`: `chat_id`, `user_id`.
- `setAdmin`: `chat_id`, `user_id`, `admin`.
- `setChatTitle`: `chat_id`, `title`.
- `setChatDescription`: `chat_id`, `description`.
- `setChatPhoto`: `chat_id`, `photo_base64`.
- `deleteChatPhoto`: `chat_id`.
- `setChatPermissions`: `chat_id`, `permissions`.
- `setWritePolicy`: `chat_id`, `policy` (`all` ou `admins`).
- `getInviteLink`: `chat_id`.
- `revokeInviteLink`: `chat_id`.
- `approveJoinRequest`, `rejectJoinRequest`: `chat_id`, `user_id`.
- `muteChat`, `unmuteChat`: `chat_id`, `until?`.
- `joinGroup`: `invite_code`.
- `leaveChat`: `chat_id`.

Toute mutation doit vérifier que le bot est membre et possède le rôle requis. Les rôles ne doivent jamais être acceptés uniquement depuis le payload client.

## Profils, présence et statuts

- `getUser`: `user_id` ou `username`.
- `getProfile`, `getProfilePhoto`: `user_id`.
- `setMyName`, `setMyBio`, `setMyPhoto`: données du bot uniquement.
- `setPresence`: `chat_id`, `presence` (`online`, `offline`, `typing`, `recording`, `uploading`).
- `getPresence`: `user_id`.
- `sendStatus`: `status`, médias et visibilité optionnels.
- `getStatuses`: pagination optionnelle.

## Événements et distribution

`getUpdates` et les webhooks doivent distribuer les mêmes événements normalisés. Types minimaux :

- `message`, `message_edited`, `message_deleted` ;
- `reaction`, `poll_vote`, `interactive_reply` ;
- `member_joined`, `member_left`, `member_promoted`, `member_demoted` ;
- `chat_joined`, `chat_left`, `chat_updated` ;
- `join_request`, `presence`, `status` ;
- `file_ready`, `error`.

Chaque événement possède `update_id`, `type`, `created_at` et un objet de données versionné. `update_id` doit rester monotone par bot pour garantir la reprise après reconnexion.

## Idempotence, sécurité et limites

Les méthodes d'envoi acceptent un `request_id` optionnel. Le serveur doit dédupliquer une même requête pendant une fenêtre configurable. Les erreurs utilisent les codes existants `400`, `401`, `403`, `404`, `409`, `413`, `415` et `429`.

Le serveur doit appliquer :

- quota par bot et par chat ;
- taille et type MIME autorisés ;
- contrôle des permissions sur chaque mutation ;
- révocation immédiate des tokens ;
- journal d'audit pour les actions sensibles ;
- blocage des abus et du spam ;
- version de contrat dans `getSession` ou une future méthode `getCapabilities`.

## Compatibilité SDK

Le SDK peut exposer une méthode avant son activation backend, mais le serveur doit répondre avec une erreur explicite `404` ou `501` et une description exploitable. Une fonctionnalité ne doit pas être considérée comme disponible tant qu'elle n'est pas annoncée par les capacités backend.
