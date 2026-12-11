# Spécification complète de mise à jour du backend ARTORA

Ce document est la feuille de route backend de l'API bots ARTORA. Il est aligné sur `BOT-API.md`, qui constitue la documentation publique de référence. Le dépôt actuel contient le SDK et les contrats ; les migrations et fonctions Edge doivent être appliquées dans le projet Supabase ARTORA.

## 1. Périmètre backend

Les composants concernés sont les migrations `0047_devices_and_bots.sql`, `0048_bot_sessions_revoke.sql` et `0049_bot_requeue.sql`, ainsi que les fonctions Edge `device-link`, `bot-manage`, `bot-api` et `bot-dispatch`. Elles utilisent `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` déjà fournis par Supabase.

Les fonctions Edge doivent vérifier elles-mêmes l'authentification : la vérification JWT de la fonction doit rester désactivée lorsque nécessaire, mais aucune route ne doit faire confiance au client sans validation serveur.

## 2. Modèle de données et migrations

### 0047 — appareils et bots

La migration doit fournir les tables et contraintes nécessaires à la création des bots officiels, aux comptes bot identifiés par un nom finissant par `bot`, à la limite de cinq bots par propriétaire, aux commandes, aux webhooks et aux événements en attente. Le token secret doit être stocké uniquement sous forme de hash ; sa valeur en clair n'est renvoyée qu'une seule fois à la création ou à la régénération.

Les événements bot doivent avoir au minimum un identifiant monotone par bot, un type, un payload JSON versionné, une date de création, un état de livraison et une date d'acquittement. La file est limitée à 1 000 événements en attente par bot ; les plus anciens sont supprimés au dépassement.

### 0048 — révocation des sessions

La régénération d'un token doit révoquer immédiatement l'ancien token, fermer les sessions dédiées du bot et invalider les webhooks en cours si nécessaire. Les sessions du client personnel doivent posséder un état `active`, `revoked` ou `expired`, une date d'expiration et un mécanisme de révocation par l'application.

### 0049 — remise en file

Les événements de webhook non confirmés doivent être remis en file jusqu'à cinq tentatives. Une réponse non-2xx, un timeout de huit secondes ou une URL indisponible doit produire une tentative avec backoff. `getUpdates` et le temps réel doivent continuer à voir les événements tant qu'ils ne sont pas acquittés par l'offset.

## 3. Authentification et autorisation

`bot-api` accepte exclusivement `Authorization: Bot <token>` pour les routes officielles. Le serveur vérifie le hash du token, l'existence du bot, son statut actif, son propriétaire et ses limites. Une session utilisateur Supabase ne doit jamais être acceptée comme substitut d'un token bot sur les routes officielles.

Toutes les mutations sont exécutées dans le contexte du bot et doivent respecter RLS, les blocages, l'appartenance aux groupes, les droits administrateur et les règles de lecture seule. Les IDs reçus du client ne remplacent jamais les contrôles de propriété ou de rôle réalisés côté serveur.

Les codes HTTP et la forme JSON sont fixes : `400` paramètre invalide, `401` token manquant ou invalide, `403` permission refusée, `404` ressource ou méthode absente, `409` conflit, `413` fichier trop lourd, `415` type non accepté et `429` limite atteinte.

## 4. `device-link` et modèle MD

`device-link` doit supporter `create` et `poll` pour le modèle client personnel. Une demande contient `kind`, `device_name`, un secret de polling, une expiration de trois minutes, un QR et un code de huit caractères affiché sous forme `ABCD-EFGH`.

Seul le titulaire du compte ciblé peut approuver une demande. Une demande destinée à un compte bot officiel doit être refusée. Une demande approuvée crée une session Supabase dont les tokens sont renvoyés une seule fois. Le titulaire reçoit une alerte et peut révoquer l'appareil depuis l'application.

Les sessions MD sont limitées à deux sessions actives par compte, sauf configuration contraire explicite. Le système doit journaliser création, approbation, refus, expiration, révocation et adresse IP approximative. La limite anti-abus est de douze demandes par adresse IP sur dix minutes.

## 5. `bot-manage`

`bot-manage` doit permettre à l'application authentifiée de créer un bot, lister ses bots, supprimer un bot, régénérer son token, consulter son état et gérer ses commandes. La création impose l'identité BOT et la limite de cinq bots par compte.

La régénération affiche le nouveau token une seule fois, invalide l'ancien dans la seconde, ferme les sessions dédiées et arrête ou réinitialise le webhook actif. La suppression doit révoquer token, sessions, webhook et événements en attente selon une transaction atomique.

## 6. `bot-api` — réception des événements

`getUpdates` accepte `offset`, `limit` de 1 à 100 et `timeout` de 0 à 25 secondes. Il renvoie les événements dont `update_id >= offset`. Lorsque le client rappelle avec `offset = dernier update_id + 1`, les événements précédents sont acquittés et supprimés. La méthode est en conflit avec un webhook actif et renvoie `409`.

`setWebhook` exige une URL HTTPS publique, un `secret_token` d'au moins huit caractères s'il est fourni et `drop_pending_updates` optionnel. Les requêtes contiennent `Content-Type: application/json`, `User-Agent: ARTORA-Bot-Webhook/1.0` et `X-Artora-Bot-Secret`. `getWebhookInfo` expose URL, nombre en attente, dernière erreur et date de dernière erreur. `deleteWebhook` permet le retour à `getUpdates`.

`getSession` crée une session Supabase dédiée au bot, renvoyant `access_token`, `refresh_token`, `supabase_url`, `anon_key` et `realtime.filter`. Le canal Realtime écoute les insertions de `bot_updates` filtrées par bot. Les événements Realtime ne suppriment pas la file `getUpdates` tant qu'un offset n'a pas été acquitté.

## 7. Format des événements

Chaque événement contient `update_id`, `type`, `created_at` et les champs propres à son type. Les types documentés sont `message`, `chat_joined`, `chat_left`, `member_joined`, `member_left`, `comment`, `mention` et `follow`.

Un message doit conserver `message.id`, `conversation_id`, `text`, `image_path`, `sticker_path`, `audio_path`, `audio_duration_ms`, `reply_to`, `kind`, `mentions`, `mentions_me` et `created_at`, ainsi que `chat` et `from`. Les messages du bot et ceux des autres bots ne doivent jamais être redistribués à ce bot.

Les événements futurs compatibles devront utiliser une enveloppe versionnée et pourront ajouter `message_edited`, `message_deleted`, `reaction`, `poll_vote`, `interactive_reply`, `presence`, `status`, `join_request` et les changements de membres sans casser les consommateurs existants.

## 8. Méthodes `bot-api`

Le backend doit implémenter les méthodes documentées dans `BOT-API.md`. Le socle existant comprend `getMe`, `getSession`, `setMyCommands`, `getMyCommands`, `deleteMyCommands`, `getUpdates`, `setWebhook`, `deleteWebhook`, `getWebhookInfo`, `getUser`, `sendMessage`, `sendPhoto`, `sendSticker`, `sendPoll`, `editMessage`, `deleteMessage`, `pinMessage`, `setReaction`, `markRead`, `getMessages`, `getFileUrl`, `getChats`, `getChat`, `getChatMembers`, `removeMember`, `setAdmin`, `setWritePolicy`, `joinGroup`, `leaveChat`, `createPost`, `deletePost`, `getPost`, `getComments`, `sendComment`, `deleteComment` et `likePost`.

Les méthodes supplémentaires exposées par le SDK (`sendVideo`, `sendAudio`, `sendVoice`, `sendDocument`, `sendAnimation`, `sendContact`, `sendLocation`, `sendVenue`, `sendMedia`, `sendButtons`, `sendList`, `sendTemplate`, `sendCarousel`, `uploadFile`, `getFile`, `downloadFile`, `deleteFile`, gestion avancée des groupes, profils, présence et statuts) doivent être activées progressivement derrière une capacité backend explicite. Tant qu'une route n'est pas déployée, elle doit renvoyer `404` ou `501` avec une description claire, jamais un succès simulé.

## 9. Validation métier et limites

Le backend impose 2 000 caractères pour les messages, 1 000 pour les commentaires, 8 Mo pour les images acceptées JPEG/PNG/WebP, 2 à 12 options pour les sondages, 50 commandes maximum avec noms `a-z0-9_` de 32 caractères maximum, 60 messages par minute dont 20 par discussion, 120 commentaires par heure et 30 publications par jour.

Un bot ne peut pas démarrer une conversation, ajouter des membres ou s'abonner à des comptes. Les membres bloqués restent bloqués pour le bot. Les actions de groupe exigent l'appartenance et le rôle administrateur requis.

## 10. Sécurité, audit et anti-abus

Les tokens ne doivent jamais apparaître dans les logs, réponses ultérieures, événements, erreurs ou tables accessibles au client. Les fichiers utilisent des buckets privés et des URLs signées d'une heure via `getFileUrl`.

Les événements sensibles sont journalisés dans une table append-only : création et régénération de token, connexion Realtime, webhook, couplage MD, actions d'administration, signalements, suspension et dépassements de quota. Les bots signalés pour spam, harcèlement, fraude ou contenu interdit doivent pouvoir être suspendus et leurs appels `bot-api` renvoyer `403`.

## 11. Tests d'acceptation obligatoires

Les migrations et fonctions doivent être validées par des tests d'intégration couvrant : création et limite de cinq bots ; token affiché une seule fois ; révocation immédiate ; refus d'une session utilisateur sur `bot-api` ; séparation stricte entre propriétaires ; lecture et acquittement `getUpdates` ; conflit webhook/polling ; cinq retries webhook ; limite de 1 000 événements ; filtrage Realtime par bot ; déduplication des événements ; contrôle RLS ; limites de taille et débit ; permissions de groupe ; URLs signées ; et absence de boucle sur les messages de bots.

La publication backend est considérée complète uniquement lorsque ces tests passent sur un environnement Supabase de staging, que `BOT-API.md` correspond au comportement déployé et que le SDK `@artoraa/client` peut exécuter les exemples long polling, webhook et Realtime.
