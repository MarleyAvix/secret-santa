<p align="center">
  <img src="docs/banner.svg" alt="Secret Santa" width="100%">
</p>

Un petit site pour organiser un Secret Santa entre collègues, en famille ou entre amis. L'organisateur crée l'événement, envoie un lien d'inscription, et chacun s'inscrit avec son nom et son prénom. Aucun e-mail demandé, aucun compte à créer.

Le tirage garantit que personne ne tombe sur soi-même et que chaque personne reçoit exactement un cadeau. L'organisateur suit les remises depuis sa page d'administration, et choisit à la création s'il voit aussi qui offre à qui ou si le tirage reste entièrement anonyme pour lui.

## Sommaire

- [Comment ça marche](#comment-ça-marche)
- [Anonymat](#anonymat)
- [Suivi des remises et relances](#suivi-des-remises-et-relances)
- [Lancer en local](#lancer-en-local)
- [Lancer avec Docker](#lancer-avec-docker)
- [Stack](#stack)
- [Tests](#tests)
- [Limites connues](#limites-connues)

## Comment ça marche

Trois liens, trois rôles :

| Lien | Pour qui | Ce qu'il permet |
| --- | --- | --- |
| **Inscription** `/e/...` | À partager aux participants | Voir l'événement et la liste des inscrits, s'inscrire avec nom et prénom |
| **Personnel** `/p/...` | Chaque participant, reçu après l'inscription | Découvrir à qui offrir son cadeau après le tirage, signaler « j'ai remis mon cadeau » |
| **Administration** `/admin/...` | L'organisateur, à garder pour lui | Ouvrir ou fermer les inscriptions, retirer un participant, lancer ou annuler le tirage, suivre les remises, régénérer un lien personnel |

Le navigateur mémorise le lien personnel sur l'appareil utilisé pour s'inscrire, pour retrouver sa page sans le recopier.

Chaque participant peut laisser une idée de cadeau à l'inscription. Elle n'est visible que par la personne qui doit lui offrir quelque chose.

## Anonymat

Deux réglages se combinent.

**Le réglage de l'organisateur**, choisi à la création de l'événement :

- **Full anonyme** (par défaut) : son tableau montre les cadeaux remis et en attente, sans les attributions. Elles ne lui sont même pas envoyées.
- **L'organisateur voit les attributions** : le tableau ajoute une colonne « Offre à ».

Le mode choisi est écrit sur la page d'inscription, avant que les participants donnent leur nom, et il ne peut pas être changé ensuite. Les idées de cadeau restent invisibles pour l'organisateur dans les deux modes.

**Le réglage de chaque donneur** : à l'inscription, la case « Je veux rester anonyme pour la personne qui recevra mon cadeau » est cochée par défaut et reste modifiable sur la page personnelle.

- Case cochée : le destinataire apprend que son cadeau est remis, sans apprendre de qui il vient.
- Case décochée : le nom du donneur apparaît sur la page du destinataire après la remise.

Cette anonymité vaut face au destinataire. Elle ne vaut pas face à l'organisateur quand celui-ci a choisi de voir les attributions : dans ce mode, il voit toutes les attributions, y compris celles des donneurs anonymes. Le texte de la case le précise avant l'inscription.

> Les liens contiennent un jeton aléatoire de 32 octets. Seule son empreinte SHA-256 est stockée en base : une copie de la base ne donne aucun lien utilisable.

## Suivi des remises et relances

Après le tirage, la page d'administration affiche un tableau de suivi : chaque participant, le statut de son cadeau (remis ou en attente), la date de remise et la date de la dernière relance. L'organisateur peut cocher un cadeau remis à la main, par exemple quand un participant le lui dit de vive voix, et filtrer la liste entre « en attente » et « remis ». Si la date de remise est passée et qu'il reste des cadeaux en attente, le tableau l'indique par un tampon « En retard ».

Le site n'envoie aucune relance : sans e-mail ni compte, il n'a aucune adresse où écrire. À la place, il prépare un message prêt à coller qui nomme les participants en attente et la date limite. L'organisateur le copie, l'envoie par son canal habituel (WhatsApp, Teams, oral), puis marque les relances dans le tableau pour garder la trace de qui a été relancé et quand.

## Lancer en local

Prérequis : Node 20 ou plus.

```bash
npm install
npm run dev
```

Le front tourne sur http://localhost:5173 et l'API sur le port 3001, avec un proxy entre les deux.

Pour tester la version de production :

```bash
npm run build
npm start
```

Le serveur écoute alors sur le port 3000 et sert le front construit. La base SQLite est créée dans `./data/secret-santa.db`.

### Variables d'environnement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `3000` | Port d'écoute du serveur |
| `DATABASE_PATH` | `./data/secret-santa.db` | Chemin du fichier SQLite |

Voir `.env.example`.

## Lancer avec Docker

Un seul conteneur, un volume pour la base :

```bash
docker compose up -d --build
```

Le site répond sur le port 3000. La base vit dans le volume nommé `secret-santa-data`, monté sur `/app/data` : elle survit aux redéploiements tant que le volume existe. Pense à le sauvegarder si l'événement compte.

Vérification rapide une fois le conteneur démarré :

```bash
curl http://localhost:3000/healthz
# {"status":"ok"}
```

## Stack

| Côté | Choix |
| --- | --- |
| Client | React et Vite, routage manuel sur les quatre routes du site |
| Serveur | Hono, dans le même processus que les fichiers statiques du front |
| Base | Drizzle ORM sur SQLite via better-sqlite3, tables créées au démarrage |
| Déploiement | Un conteneur Docker, un volume pour la base |

L'interface reprend les codes d'une carte de vœux ancienne : affiche vert pin, guirlande, sapin façon linogravure, neige sur les fonds sombres, registre numéroté des participants, tampons pour les statuts, destinataire révélé dans un pli cacheté.

## Tests

```bash
npm test
npm run typecheck
```

Les tests couvrent l'algorithme de tirage (aucun auto-tirage, destinataires uniques, plusieurs tailles de groupe) et le parcours complet de l'API sur une base temporaire : création, inscriptions, doublon refusé, tirage, les deux modes d'anonymat, la révélation du donneur au destinataire, suivi des cadeaux et des relances, migration des anciennes bases, régénération de lien, annulation du tirage.

## Limites connues

Sans e-mail ni compte, l'identité repose entièrement sur les liens. Deux conséquences à connaître :

- **Inscription sous un faux nom.** Toute personne qui a le lien d'inscription peut s'inscrire sous le nom d'un autre. L'organisateur peut retirer un participant avant le tirage, ce qui suffit dans un contexte de bureau où la liste des inscrits est visible de tous.
- **Perte du lien personnel.** Si un participant perd son lien et change d'appareil, il ne peut pas le récupérer seul. L'organisateur régénère un nouveau lien depuis l'administration et le lui transmet. L'ancien lien cesse alors de fonctionner.

Le lien d'administration mérite le même soin : quiconque l'a peut lancer le tirage ou retirer des participants. En mode full anonyme, il ne donne accès à aucune attribution. Dans l'autre mode, il les montre toutes, comme annoncé aux participants.
