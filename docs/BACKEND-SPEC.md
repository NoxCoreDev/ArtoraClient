# Spécification backend : sécurité des bots et du client personnel

Destinataire : équipe backend ARTORA (fonctions `device-link`, `bot-api`, `bot-manage`, `bot-dispatch`).

Objet : appliquer côté serveur les règles décrites dans `docs/BOT-API.md`. Ces règles ne peuvent pas être respectées par le SDK seul : elles doivent être imposées par le serveur.

Priorité : P0 = à faire avant la prochaine publication ; P1 = dans le sprint suivant ; P2 = amélioration.

---

## B1 — `device-link` : couplage réservé au titulaire du compte (P0)

**Contexte.** Un couplage `kind: "client"` donne à un programme l'accès à un compte. Il ne doit être approuvé que par le titulaire de ce compte.

**Changements.**
- Lors de `action: "poll"` qui passe à `approved`, vérifier que l'utilisateur qui valide depuis l'application est bien le titulaire du compte cible. Refuser sinon.
- Refuser la création d'un couplage `kind: "client"` lorsque le `device_name` ou la demande sont associés à un bot officiel (compte se terminant par `bot`).
- Un couplage ne peut pas être approuvé depuis un autre compte que celui qu'il concerne, même si le code est transmis.
- Conserver le rejet pour `expired`, `consumed`, `rejected` (comportement actuel).

**Critères d'acceptation.**
- Test : un compte A ne peut pas approuver un couplage destiné au compte B → refus 403.
- Test : un couplage `kind: "client"` pour un compte bot → refus 403.
- Test : un couplage approuvé par le titulaire aboutit comme aujourd'hui.

---

## B2 — Alerte à chaque nouveau couplage client (P0)

**Changements.**
- À chaque `approved` pour `kind: "client"`, envoyer une notification au titulaire : nom de l'appareil, date, adresse IP approximative, bouton **Déconnecter**.
- L'alerte est envoyée par notification in-app et, si possible, par e-mail.
- Journaliser le couplage dans une table d'audit (utilisateur, appareil, IP, date, résultat).

**Critères d'acceptation.**
- Un couplage approuvé génère une notification visible dans les 30 secondes.
- L'entrée d'audit existe, même si l'envoi de la notification échoue.

---

## B3 — Plafond de sessions client par compte (P0)

**Changements.**
- Limiter à **2** le nombre de sessions `kind: "client"` actives par compte (valeur configurable).
- Au-delà, refuser la création d'un nouveau couplage avec un message clair : « Trop d'appareils connectés. Déconnectez-en un depuis Paramètres › Appareils connectés. »
- Les sessions expirées ou révoquées ne comptent pas.

**Critères d'acceptation.**
- Une 3e session est refusée.
- Révoquer une session libère une place.

---

## B4 — `bot-api` : jeton officiel uniquement (P0)

**Changements.**
- Accepter en-tête `Authorization: Bot <jeton>` seulement pour un jeton émis par `bot-manage` pour un bot existant.
- Refuser les jetons de session utilisateur sur les routes `bot-api` qui agissent pour un bot.
- Vérifier que le bot a bien été créé depuis l'application (et pas par une API non documentée).
- Refuser les appels sur les routes marquées « réservées au SDK » si le client n'envoie pas l'en-tête `User-Agent` du SDK (`@artoraa/client/<version>`). Ce n'est pas une protection forte, mais elle permet d'identifier les usages hors SDK. Passer en P1 si cela pose problème aux intégrations existantes.

**Critères d'acceptation.**
- Un appel avec une session utilisateur sur `sendMessage` (en tant que bot) est refusé 401.
- Un appel avec un jeton de bot révoqué est refusé 401.

---

## B5 — Révocation et régénération de jeton (P0)

**Changements.**
- `Régénérer le jeton` invalide immédiatement l'ancien jeton et ferme les sessions du bot (`getSession`, webhooks en cours).
- Le nouveau jeton n'est affiché qu'une seule fois. Aucune route ne doit le renvoyer ensuite.

**Critères d'acceptation.**
- L'ancien jeton renvoie 401 dans la seconde qui suit la régénération.
- Aucune route ne renvoie le jeton en clair après création.

---

## B6 — Signalement et suspension de bot (P1)

**Changements.**
- Bouton **Signaler** sur la fiche d'un bot : motif (spam, arnaque, harcèlement, contenu interdit, autre) et description facultative.
- Au-delà de **3 signalements distincts** dans 24 h, suspendre le bot automatiquement (`bot-api` renvoie 403 « Bot suspendu »), et notifier son propriétaire.
- File de revue pour l'équipe ARTORA.

**Critères d'acceptation.**
- Un même utilisateur ne peut signaler un bot qu'une fois par 24 h.
- La suspension est effective pour `bot-api` sous 1 minute.

---

## B7 — Détection des usages hors règles (P1)

**Changements.**
- Détecter les bots qui appellent `bot-api` à un débit anormal (au-dessus des limites documentées de manière répétée).
- Détecter les messages contenant des codes de couplage (format `ABCD-EFGH` ou équivalent) envoyés par un bot, et les bloquer.
- Journaliser ces événements dans l'audit.

**Critères d'acceptation.**
- Un message envoyé par un bot contenant un code de couplage est refusé 400 avec une raison explicite.

---

## B8 — Journal d'audit (P1)

**Changements.**
- Table d'audit en append-only : couplages, approbations, refus, régénérations de jeton, suspensions, signalements.
- Conservation 12 mois minimum.
- Accès réservé à l'équipe de confiance et sûreté.

---

## B9 — Mise à jour de la documentation publique (P0)

**Changements.**
- Publier `docs/BOT-API.md` comme page officielle de développeurs, et lier le SDK depuis l'application (Paramètres › Développeurs).
- Ajouter la page « Conditions des bots » à partir de la section 9 de la doc.
- Mettre à jour le texte de l'écran « Connecter un appareil » : le titulaire doit approuver lui-même, et le texte d'avertissement actuel est conservé.

---

## Ordre de livraison

1. P0 : B1, B2, B3, B4, B5, B9.
2. P1 : B6, B7, B8.
3. P2 : tout ce qui améliore le typage, les tests de charge et les métriques.

## Hors périmètre

- Tout mécanisme permettant à un bot de générer, distribuer ou relayer des codes de couplage pour des tiers.
- Toute route qui permet à un bot de lier un compte autre que le sien.
