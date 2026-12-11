# Surface fonctionnelle du SDK ARTORA

`@artoraa/client` fournit l'API développeur des bots ARTORA. Les concepts sont inspirés des SDK temps réel modernes, dont Baileys, mais toutes les opérations utilisent le backend natif ARTORA.

## Messages et médias

Le client expose `sendMessage` / `sendText`, `sendPhoto`, `sendVideo`, `sendAudio`, `sendVoice`, `sendDocument`, `sendSticker`, `sendAnimation`, `sendContact`, `sendLocation`, `sendVenue`, `sendPoll`, `sendQuiz`, `sendButtons`, `sendList`, `sendTemplate`, `sendCarousel` et `sendMedia`.

Les opérations de cycle de vie sont `editMessage`, `deleteMessage`, `forwardMessage`, `copyMessage`, `pinMessage`, `unpinMessage`, `setReaction` / `react`, `markRead`, `markUnread`, `getMessage` et `getMessageHistory`.

## Fichiers

Les intégrations peuvent utiliser `uploadFile`, `getFile`, `getFileUrl`, `downloadFile` et `deleteFile`. Les données de fichier doivent être encodées selon le contrat backend configuré pour l'application.

## Groupes et conversations

Sont disponibles : `createGroup`, `getChats`, `getChat`, `getChatMembers`, `addMembers`, `removeMembers`, `removeMember`, `promoteMember`, `demoteMember`, `setAdmin`, `setChatTitle`, `setChatDescription`, `setChatPhoto`, `deleteChatPhoto`, `setChatPermissions`, `setWritePolicy`, `getInviteLink`, `revokeInviteLink`, `approveJoinRequest`, `rejectJoinRequest`, `muteChat`, `unmuteChat`, `joinGroup` et `leaveChat`.

## Profils, présence et statuts

Le SDK expose `getUser`, `getProfile`, `getProfilePhoto`, `setMyName`, `setMyBio`, `setMyPhoto`, `setPresence` / `updatePresence`, `getPresence`, `sendTyping`, `sendRecording`, `sendUploading`, `sendStatus` et `getStatuses`.

## Événements et état local

Les événements bruts restent disponibles avec `bot.on("update", handler)`. Les événements normalisés incluent notamment `messages.upsert`, `chats.upsert`, `chats.update` et `group.participants.update`.

`makeInMemoryStore()` conserve localement les messages, chats et contacts, avec `loadMessage`, `loadMessages`, `toJSON` et `fromJSON`. Un store persistant peut reprendre le même contrat.

## Contrat d'implémentation

Chaque méthode du SDK appelle une méthode nommée du `bot-api` ARTORA. Le backend doit donc exposer et autoriser les routes avant leur utilisation en production. Une méthode du SDK ne contourne jamais les permissions, limites de débit ou règles de sécurité du serveur.
