# Mettre SOREA en ligne, en privé

But : SOREA tourne sur Internet, en https, mais seules les personnes qui ont le mot de passe peuvent l'ouvrir.
Google ne l'indexe pas. Le jour venu, on enlève le mot de passe et le site devient public.

Hébergeur conseillé : **Railway** (railway.com). Il fait tourner SOREA comme sur ton ordinateur, avec un
**disque permanent** : la base SQLite et les fichiers envoyés (avatars, Mot à moi) y restent d'une mise à jour à
l'autre. Coût : environ 5 $ par mois.

> Pourquoi pas Vercel ? Vercel n'a pas de disque permanent. Il faudrait changer de base de données (PostgreSQL)
> et ranger les fichiers ailleurs : un gros chantier, inutile pour démarrer.

---

## Ce qui est déjà prêt dans le code

| Quoi | Où |
|---|---|
| Page d'accès privée aux couleurs de SOREA (variable `SITE_PRIVE_MOT_DE_PASSE`), retenue 30 jours par un cookie | `src/proxy.ts` |
| Le webhook Stripe reste joignable malgré le mot de passe | `src/proxy.ts` |
| Base de données lue dans `DATABASE_URL` | `prisma/schema.prisma`, `.env` (local) |
| Fichiers envoyés rangés sur le disque permanent (variable `UPLOADS_DIR`) | `src/lib/dossierEnvois.ts` |
| Fichiers envoyés servis depuis ce disque, Mot à moi visible seulement par sa propriétaire | `src/app/api/fichiers/[...chemin]/route.ts`, `next.config.ts` |
| Démarrage en ligne : applique les migrations puis lance le site | script `start:prod` dans `package.json` |
| Donner le rôle admin à ton vrai compte | `scripts/promouvoir-admin.js` |

---

## Prix Stripe réels (créés le 2026-12-12, produit « Abonnement SOREA »)

Pas secrets. À mettre dans les variables **en même temps que la clé `sk_live_…`** (un prix réel ne marche
pas avec une clé de test, et inversement) :

```
STRIPE_PRICE_ID_ABONNEMENT=price_1Ule5uPmhdIP56imlbY6axqW         (mensuel, 5,99 €)
STRIPE_PRICE_ID_ABONNEMENT_ANNUEL=price_1UleChPmhdIP56imrGina0Hc  (annuel, 35,88 €)
```

---

## Étapes (à faire toi-même : ce sont tes comptes et tes clés)

### 1. Pousser le code sur GitHub
Le dépôt `SOREA-sea/SOREA` existe déjà. Commite et pousse la branche que tu veux mettre en ligne.

### 2. Créer le projet sur Railway
1. Crée un compte sur railway.com (connexion avec GitHub, c'est le plus simple).
2. « New Project » → « Deploy from GitHub repo » → choisis `SOREA-sea/SOREA` et la branche.
3. Dans le service créé, onglet **Settings** :
   - **Start Command** : `npm run start:prod`
   - **Build Command** : laisse vide (Railway lance `npm run build` tout seul).
4. Ajoute un **Volume** (clic droit sur le service → « Attach volume ») monté sur **`/data`**.

### 3. Variables (onglet **Variables** du service)
Colle-les une par une. Les valeurs entre ‹ › sont à toi.

```
DATABASE_URL=file:/data/sorea.db
UPLOADS_DIR=/data/uploads
NEXT_PUBLIC_APP_URL=‹l'adresse https donnée par Railway, ex. https://sorea-production.up.railway.app›

SITE_PRIVE_MOT_DE_PASSE=‹un mot de passe long, que tu donneras aux personnes invitées›

STRIPE_SECRET_KEY=‹sk_test_… pour commencer, sk_live_… plus tard›
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=‹pk_test_… / pk_live_…›
STRIPE_PRICE_ID_ABONNEMENT=‹price_… mensuel›
STRIPE_PRICE_ID_ABONNEMENT_ANNUEL=‹price_… annuel›
STRIPE_WEBHOOK_SECRET=‹whsec_… du webhook créé à l'étape 5›

BREVO_API_KEY=‹clé API Brevo (xkeysib-…)›
MAIL_FROM=SOREA <contact@sorea-sea.com>
```

> Railway (essai, Free, Hobby) bloque l'envoi SMTP : les e-mails partent par l'API web de **Brevo**
> (`BREVO_API_KEY`), le domaine sorea-sea.com doit y être authentifié. Les variables `SMTP_…` (Zoho) ne servent
> qu'en l'absence de `BREVO_API_KEY` (voir `src/lib/email.ts`).

Facultatives (les fonctions concernées ne marchent pas sans elles, le reste du site oui) :
`GEMINI_API_KEY` (chat, Miroir IA, affirmation du jour, « Le saviez-vous »), `MIROIR_API_KEY`,
`ABSTRACT_API_KEY` (vérification des adresses e-mail), `NEXT_PUBLIC_OPENWEATHERMAP_API_KEY` (météo),
`STRIPE_ONBOARDING_RETURN_URL` et `STRIPE_ONBOARDING_REFRESH_URL` (comptes Stripe des coachs).

**Les e-mails sont obligatoires en ligne** : sans Brevo, personne ne reçoit le lien de vérification, donc
personne ne peut se connecter (y compris toi).

Après avoir changé une variable, Railway redéploie tout seul.

### 4. Vérifier que le site est privé
Ouvre l'adresse Railway : une page SOREA demande le mot de passe. Une fois tapé, le site s'affiche et ce
navigateur s'en souvient 30 jours. Changer le mot de passe sur Railway oblige tout le monde à le retaper.

### 5. Brancher le webhook Stripe
Tableau de bord Stripe → Développeurs → Webhooks → « Ajouter un endpoint » :
- adresse : `‹NEXT_PUBLIC_APP_URL›/api/payments/webhook`
- événements : `payment_intent.succeeded`, `charge.refunded`, `checkout.session.completed`,
  `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`,
  `charge.dispute.created`

Copie le `whsec_…` affiché dans la variable `STRIPE_WEBHOOK_SECRET`.
Commence en **mode test** : tu vérifies tout avec la carte 4242 4242 4242 4242 avant de passer aux clés réelles.

### 6. Créer ton compte admin
La base en ligne part **vide** : aucun compte de test, pas d'admin `admin@sorea.local`.
Il n'y a plus de jeu de données de test (seed) : le premier compte admin se crée avec `scripts/promouvoir-admin.js`.
1. Inscris-toi normalement sur le site en ligne et confirme ton e-mail.
2. Sur Railway, ouvre le terminal du service (« … » → « Shell ») et tape :
   `node scripts/promouvoir-admin.js ‹ton adresse e-mail›`

### 7. Plus tard : ton propre nom de domaine
Railway → Settings → Networking → « Custom Domain ». Pense ensuite à changer `NEXT_PUBLIC_APP_URL` et l'adresse
du webhook Stripe.

### 8. Le jour de l'ouverture au public
Supprime la variable `SITE_PRIVE_MOT_DE_PASSE`. Railway redéploie : le site est ouvert à tous.

---

## À savoir
- **Sauvegardes** : la base est le fichier `/data/sorea.db`. Railway permet des sauvegardes du volume
  (onglet Backups) : active-les.
- **Une seule instance** : garde 1 réplique du service (réglage par défaut). Plusieurs copies du site ne
  partageraient ni la base SQLite ni les limites anti-abus (gardées en mémoire).
- **Anciens fichiers de test** : `public/uploads/` contient des avatars et des fichiers Mot à moi de comptes de
  test, suivis par git. En ligne, les fichiers Mot à moi ne sont jamais servis depuis là (ni la liste
  `messages.json`). Tu peux les retirer du dépôt quand tu veux.
