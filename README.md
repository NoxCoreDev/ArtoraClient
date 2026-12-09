# @artora/client

Client Node.js pour ARTORA, sur le modèle « compte personnel » de l'API (couplage par QR code).

## Installation

```bash
npm install
cp .env.example .env   # renseigner ARTORA_ANON_KEY
npm start
```

Scanner le QR affiché depuis l'app : Paramètres › Appareils connectés › Connecter un appareil.

## Sécurité

- Ne jamais demander à quelqu'un de scanner votre QR ou de saisir votre code.
- `artora-session.json` contient des jetons : il est ignoré par Git.
- Usage prévu : vos propres outils. Pour un bot public, utiliser le bot officiel de l'API.

## Limites connues

- `sendMessage` n'est pas encore implémenté : le schéma d'insertion de la table `messages` n'est pas documenté.
