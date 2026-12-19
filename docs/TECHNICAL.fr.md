# Djalumo Agro · Documentation technique

[English](TECHNICAL.md) · **Français** · [Retour à la présentation du projet](../README.fr.md)

La vitrine numérique de Djalumo Agro, plateforme d’intelligence décisionnelle agricole qui transforme tout budget, de 100 USD à plus d’un million, en un Plan de saison chiffré. Le site est bilingue (anglais d’abord, français ensuite), fonctionne sur les réseaux mobiles lents et dispose d’un vrai backend pour les demandes de contact, de démo et la lettre d’information.

Porteur du projet : Franck Junior Djandja Tomwa · Zone pilote : Foumbot, Ouest Cameroun.

## Contenu

| Domaine | Rôle |
| --- | --- |
| Site | 14 pages (Accueil, Planificateur de saison, Preuves terrain, Plateforme, Intelligence, Solutions, Données, Impact, À propos, Contact, Demander une démo, Lettre d’information, Confidentialité, Conditions) et une page 404, adresses propres, anglais et français |
| Carte mondiale des corridors | Pièce centrale de l’accueil : carte du monde en points avec des flux animés depuis la zone de production de Foumbot vers les ports de Douala et de Kribi, puis vers l’Afrique centrale, de l’Ouest et de l’Est, l’Europe, le Moyen-Orient, la Chine, les États-Unis et l’Amérique du Sud. Filtre par corridor, détails au survol, zoom et déplacement, distances maritimes, encart « du champ au port » sur le Cameroun et quatre chiffres sourcés sur les ports et l’export |
| Preuves terrain | 73 photographies du pilote en 8 planches (planches, légendes et lectures du rapport), chaque planche reliée à sa phase, à son problème terrain et à la fonction correspondante du Planificateur ; archives terrain, dates issues des métadonnées, visionneuse plein écran au clavier et au balayage |
| Planificateur de saison v2 | En entrée : capital (dès 100 USD, six devises), culture, situation en eau et date de démarrage. En sortie : taille de la parcelle, itinéraire technique daté, budget ligne par ligne, liste d’achats, bilan hydrique, risques, comparaison des mois de démarrage et quatre issues (bonne, moyenne, faible, échec). Chaque chiffre renvoie à sa source |
| Carte des données en Afrique | Page Données : carte de l’Afrique avec couches (couverture des données publiques, zone pilote, expansion prévue), survol, sélection, zoom, déplacement, pincement |
| Graphiques | Chiffres sourcés des terres et de l’irrigation au Cameroun, profondeur temporelle des données publiques, feuille de route avec jalons, explorateur d’architecture |
| Formulaires | Contact, demande de démo, lettre d’information : validation côté client et serveur, pot de miel, piège temporel, limitation de débit, Cloudflare Turnstile en option, consentement |
| Backend | `POST /api/contact`, `POST /api/demo`, `POST /api/newsletter`, `GET /api/unsubscribe`, `GET /api/health` |
| Base de données | PostgreSQL à migrations versionnées : une fiche par personne reliée à tous ses envois, journal d’audit non modifiable, rôles, sessions, fonction d’effacement |
| Administration | `/admin` : connexion sans mot de passe, rôles, boîte de réception unifiée, contacts, newsletter, notes, exports CSV, équipe, journal, santé de la base |
| Courriels | Couche de notification pour Resend ou Brevo, sélectionnée par variable d’environnement |
| Mesure d’audience | Couche d’événements indépendante du fournisseur ; adaptateurs Plausible ou GA4 activés seulement s’ils sont configurés |

## Technologies

Site statique généré à partir de modules JavaScript simples (aucun framework au chargement, environ 270 Ko compressés, données cartographiques et base de connaissances du Planificateur comprises), fonctions serverless Node 20, validation Zod, pilote `postgres` avec requêtes paramétrées. Hébergement cible : Vercel (tout hébergeur Node fonctionne avec `scripts/serve.mjs`).

Le Planificateur de saison fonctionne aujourd’hui sur ce site. Le reste de la plateforme produit (modèles, API, application mobile) suivra l’architecture du rapport produit : Python, FastAPI, PostgreSQL avec PostGIS, Flutter et Next.js. Ce dépôt est le site de l’entreprise.

## Structure du dépôt

```
api/                 points d’accès serverless (un fichier par route)
lib/                 configuration, validation, sécurité, base de données, e-mails, synchronisation newsletter, gestionnaires
db/migrations/       migrations PostgreSQL numérotées (0001_baseline.sql, 0002_crm_and_admin.sql…), appliquées une seule fois
lib/admin/           espace d’administration : requêtes, sécurité, point d’accès /api/admin
site/admin/          interface /admin (HTML, JavaScript et CSS sans dépendance)
site/src/            sources du site : i18n.js et i18n-v3.js (tout le contenu, EN et FR), core.js, viz.js, world.js (carte des corridors),
                     field.js (preuves terrain et visionneuse), pages.js, analytics.js, styles.css
site/src/engine.cjs  moteur du Planificateur (fonctions pures, exécutées dans le navigateur et dans les tests Node)
site/src/planner.js  interface du Planificateur
site/data/kb.json    base de connaissances lue par le moteur (générée, ne pas modifier à la main)
data/research/       notes de recherche par culture, sur les coûts au Cameroun, la production sous abri et les machines, avec toutes les sources
scripts/kb/          build_kb.py : transforme les notes de recherche en site/data/kb.json
site/template.html   gabarit HTML, métadonnées, données structurées
site/geo.json        géométrie de l’Afrique générée par scripts/geo.mjs
site/geo-world.json  carte du monde en points, corridors et encart Cameroun générés par scripts/geo-world.mjs
site/img/field/      73 photographies de terrain en deux tailles (WebP), produites par scripts/photos/build_photos.py
site/data/photos.json  dimensions, planche, lettre et date de chaque photographie (générées)
data/field/          manifest.json : fichier d’origine, planche et lettre de chaque photographie
site/img/            autres photographies optimisées (WebP)
site/build.mjs       construction : production (public/), aperçu en un seul fichier (dist-artifact/) ou version Android (android-www/)
android/             projet Android natif (Capacitor 8) ; android/play/ contient l'icône et le visuel Google Play
capacitor.config.json  identifiant, nom et barres système de l'application
scripts/             migrate.mjs, serve.mjs, geo.mjs, geo-world.mjs, photos/
tests/               tests unitaires, tests des points d’accès, tests d’intégration PostgreSQL
```

## Lancer en local

```bash
npm install
cp .env.example .env            # renseigner au minimum DATABASE_URL
npm run db:migrate              # crée les tables
npm run build                   # génère public/
node --env-file=.env scripts/serve.mjs   # http://localhost:3000
```

Avec l’outil Vercel, `npm run dev` remplace `scripts/serve.mjs`.

## Déployer

1. Importer le dépôt dans Vercel. La commande de construction et le dossier de sortie sont définis dans `vercel.json`. Le site répond à `https://agro.djalumo.com`, son adresse publique ; `djalumo-agro.vercel.app` et `www.djalumo.com` y renvoient les visiteurs (la seconde par une redirection temporaire, pour garder le domaine de la marque libre pour un futur site d’ensemble). Régler `SITE_URL` pour le construire pour une autre adresse.
2. Dans le projet Vercel, ouvrir Storage et créer une base PostgreSQL Neon reliée au projet. Elle fournit `DATABASE_URL`.
3. Redéployer : chaque construction applique les migrations manquantes de `db/migrations` (voir plus bas), les tables sont donc créées sans aucune manipulation.
4. Ajouter les variables facultatives de `.env.example` (courriels, Turnstile, `RATE_LIMIT_SALT`). Pour réserver les formulaires à l’adresse publique, régler `ALLOWED_ORIGINS`.
5. Vérifier `https://votre-domaine/api/health` : la réponse doit contenir `"database":"ok"`.

## Variables d’environnement

| Variable | Utilisée par | Rôle |
| --- | --- | --- |
| `SITE_URL` | construction, serveur | Adresses canoniques, plan du site, liens de désinscription |
| `DATABASE_URL` | serveur | Connexion PostgreSQL |
| `ALLOWED_ORIGINS` | serveur | Origines autorisées à envoyer vers `/api` |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` | serveur | Notifications (`resend`, `brevo`, `console`, `none`) |
| `CONTACT_EMAIL` | serveur | Adresse publique de Djalumo Agro, destinataire principal de chaque formulaire (par défaut `franck.djandja@djalumo.com`) ; elle reçoit aussi les réponses aux courriels envoyés aux visiteurs |
| `CONTACT_NOTIFICATION_EMAIL` | serveur | Destinataires supplémentaires des formulaires, par exemple une boîte de secours : un message arrive même si l’une des boîtes est indisponible. Une boîte d’envoi Gmail (`GMAIL_USER`) reçoit aussi une copie |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | serveur | Envoi par la boîte Zoho de Djalumo Agro : `smtppro.zoho.com` (ou `smtppro.zoho.eu`), l’adresse `franck.djandja@djalumo.com` et un mot de passe d’application Zoho. Port 465 par défaut ; l’expéditeur affiché est « Djalumo Agro » |
| `NEWSLETTER_NOTIFY` | serveur | `true` envoie à l’équipe une alerte pour chaque nouvel abonné |
| `NEWSLETTER_FROM` | serveur | Expéditeur de la lettre, par exemple `Djalumo Agro <lettre@djalumo.com>`, alias de la boîte d’envoi ; les autres e-mails gardent `EMAIL_FROM` |
| `NEWSLETTER_SIGNING_SECRET` | serveur | Clé facultative des liens suivis de la newsletter ; dérivée du secret de messagerie si absente |
| `NEWSLETTER_HOUR`, `NEWSLETTER_BATCH`, `NEWSLETTER_CHECK_LIVE` | serveur | Première heure d’envoi, heure du Cameroun (6), e-mails par passage (60), vérification que la page d’un article répond avant de l’annoncer (`true`) |
| `CRON_SECRET` | serveur, GitHub | Si elle existe, `/api/cron` ne s’exécute qu’avec `Authorization: Bearer <secret>` (Vercel Cron l’envoie) ; mettre la même valeur en secret du dépôt pour le workflow Newsletter |
| `NEWSLETTER_PROVIDER`, `NEWSLETTER_PROVIDER_KEY`, `NEWSLETTER_LIST_ID` | serveur | Synchronisation optionnelle avec Brevo ou Mailchimp |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | construction / serveur | Vérification Cloudflare Turnstile |
| `RATE_LIMIT_SALT` | serveur | Sel du hachage des clients (aucune adresse IP brute n’est stockée) |
| `FORM_MIN_FILL_MS` | serveur | Seuil du piège temporel |
| `ANALYTICS_PROVIDER`, `ANALYTICS_ID` | construction | `vercel` par défaut (Web Analytics, sans cookie), `plausible` (domaine), `ga4` (identifiant de mesure) ou `none` |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | construction | Codes de propriété pour Google Search Console et Bing Webmaster Tools, écrits sur la page d’accueil seulement |

Les secrets ne sont lus que sur le serveur. Le navigateur ne reçoit que `SITE_URL`, la clé publique Turnstile et les réglages de mesure d’audience.

## Cycle d’une requête

`méthode → origine → type de contenu → taille (16 Ko) → limitation de débit → validation du schéma → pot de miel et piège temporel → Turnstile → contexte → base de données → notification → réponse`

* Contexte : chaque formulaire enregistre aussi sa provenance dans `request_contexts` : pays, région et ville donnés par les en-têtes de géolocalisation de l’hébergeur (l’adresse réseau elle-même n’est jamais conservée, seulement une empreinte salée), appareil, système et navigateur, la page, la première page de la visite, le site d’origine et les balises de campagne (`utm_*`), que le site garde pour l’onglet dans `sessionStorage` et envoie sous `ctx`.

* Les erreurs de validation renvoient `422` avec le nom des champs invalides ; le formulaire les signale.
* Les robots qui remplissent le pot de miel ou envoient trop vite reçoivent un `200` normal et rien n’est stocké.
* Limites : 5 demandes de contact, de démo ou de devis et 8 inscriptions par client et par tranche de 10 minutes, partagées entre instances via PostgreSQL.
* Un courriel en échec ne fait jamais perdre un envoi : l’enregistrement est stocké d’abord.
* Les erreurs n’exposent jamais d’informations internes : `{"status":"error","error":"server_error"}`.

## Rapports PDF

Le planificateur propose un rapport PDF premium du plan en cours. Rien n’est téléchargeable depuis le navigateur :

1. Le visiteur envoie sa demande (nom, adresse électronique, téléphone facultatif, profil, lieu, langue du rapport, consentement) avec les réglages du plan à `POST /api/report`. Mêmes protections que les autres formulaires, plus un contrôle des réglages avec la base de connaissances.
2. Le visiteur reçoit un lien pour confirmer son adresse. Le lien ouvre une page avec un bouton : un robot qui analyse les liens ne confirme jamais rien.
3. L’administrateur (`REPORT_ADMIN_EMAIL`) reçoit le résumé et le PDF tel qu’il serait envoyé, avec un lien d’examen.
4. Sur la page d’examen, l’administrateur valide (le PDF est régénéré et envoyé au demandeur) ou refuse (avec un message courtois facultatif).

Les messages partent de la boîte Zoho de Djalumo Agro (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) ; un compte Gmail avec `GMAIL_USER` et `GMAIL_APP_PASSWORD` fonctionne aussi. Après tout changement de ces variables dans Vercel, redéployer, puis ouvrir `/api/health?mail=verify` : la réponse doit contenir `"mail":"ok"` (connexion au serveur d’envoi, sans envoyer de message). Sans service d’envoi, les formulaires restent enregistrés dans la base mais aucun courriel ne part. Le rapport validé est envoyé en pièce jointe et par un lien de téléchargement valable 60 jours. Variables facultatives : `REPORT_ADMIN_EMAIL`, `REPORT_ADMIN_LANG` (`fr` par défaut), `REPORT_SIGNING_SECRET`, `REPORTS_ENABLED=false` pour couper le service. Les liens sont signés (HMAC) et expirent (7 jours pour confirmer, 30 jours pour examiner). Avec une base de données, chaque décision est à usage unique et enregistrée dans `report_requests` ; sans base, le circuit fonctionne avec les liens signés.

Traçabilité : chaque PDF est enregistré dans `documents` (exemplaire `review` ou `delivery`, langue, pages, taille, SHA-256). L’exemplaire envoyé au demandeur est conservé à l’octet près : le lien de téléchargement sert exactement ce qui a été envoyé, et l’administration peut l’ouvrir. `document_events` enregistre chaque étape : généré, envoyé (à l’équipe ou au demandeur), téléchargé (avec le pays et l’appareil), ouvert pour examen, téléchargé depuis l’administration. `report_requests.downloads` compte les téléchargements. Chaque e-mail du circuit figure dans `email_messages`.

## Newsletter

L’inscription est confirmée par e-mail (double consentement), puis la newsletter est réellement envoyée.

1. `POST /api/newsletter` enregistre l’adresse en `PENDING` avec sa langue, sa fréquence (`daily` ou `weekly`) et son contexte, et envoie aussitôt l’e-mail de confirmation. Une seconde demande dans les deux minutes n’envoie rien de plus.
2. Le lien `/api/newsletter?a=confirm` ouvre une page avec un bouton (les scanners de messagerie ne confirment jamais). À la confirmation, l’adresse passe en `SUBSCRIBED` et un e-mail de bienvenue avec les trois derniers articles part aussitôt. Une adresse non confirmée reçoit un rappel après 48 heures et est effacée au bout de 30 jours.
3. Chaque matin, `/api/cron` compose l’édition du jour avec les articles parus ce jour-là dans `site/data/insights.txt` (date du Cameroun, jamais avant `NEWSLETTER_HOUR`, jamais deux fois, et seulement une fois la page de l’article en ligne), met en file un e-mail par abonné du matin, et le vendredi une édition hebdomadaire pour les autres. Vercel Cron l’appelle une fois par jour (`vercel.json`), le workflow `Newsletter` quelques fois de plus le matin, et l’administration à la demande. Tout est idempotent : un passage peut être répété ou interrompu sans jamais rien envoyer deux fois.
4. L’envoi passe par une file (`newsletter_deliveries`) : chaque e-mail est réservé dix minutes avant de partir, un e-mail refusé est retenté plus tard, trois fois au plus, et une adresse qui échoue trois fois de suite est mise de côté (`unsubscribe_reason = bounce`).
5. Les liens des e-mails passent par `/api/newsletter?a=go`, signés HMAC : le clic est enregistré (pays, appareil ; scanners de messagerie et robots exclus) et le lecteur arrive sur la page avec `utm_source=newsletter`. Chaque e-mail porte `List-Unsubscribe` avec désinscription en un clic (RFC 8058) et un lien vers `/api/newsletter?a=prefs` pour changer de fréquence ou de langue.

Les e-mails (`lib/newsletter/render.js`) sont construits comme une lettre de presse : l’en-tête Djalumo Agro (`site/img/email/`), une ligne d’édition datée, des titres en serif (Iowan Old Style sur les appareils Apple, Georgia ailleurs), un extrait de l’article, la signature du fondateur et un lien pour lire la lettre dans le navigateur (`?a=view`, signé). Tableaux et styles en ligne uniquement, en français ou en anglais, avec une version texte. `site/img/email/djalumo-agro-avatar.png` est le logo carré pour la photo de profil de l’expéditeur. Le moteur est `lib/newsletter/engine.js`.

## Usage du Planificateur

Quand un visiteur modifie un plan, que les réglages restent stables quatre secondes et diffèrent du plan affiché à l’arrivée, le site les envoie à `POST /api/event` : culture, produit, mode, surface ou budget, monnaie, eau, conduite, terrain, marché, mois de départ et résultat. Ni nom, ni e-mail, ni adresse réseau : seulement le pays et l’appareil vus par la requête, et l’empreinte d’un nombre aléatoire gardé pour l’onglet, pour distinguer les visites. Les robots sont ignorés et le point d’entrée est limité en débit. L’administration transforme `planner_runs` en statistiques.

## Offres sur devis

La page `/offers` (`/fr/offers`) décrit les offres sans prix : Découverte (gratuite), Essentiel, Expert, Plan bancable, Suivi de projet (Ouest du Cameroun), Institutions et la liste d’attente de Djalumo Pro. Les prix figurent dans chaque devis. Le formulaire envoie à `POST /api/quote` l’offre, le profil, la culture, l’ordre de grandeur du budget, le calendrier et le message ; la demande est stockée dans `quote_requests` puis notifiée à `CONTACT_NOTIFICATION_EMAIL` avec l’adresse du demandeur en réponse. Depuis un plan, le bouton « Voir les offres » ouvre la page avec la culture, le budget et le résumé du plan déjà remplis. Le courriel qui livre un rapport PDF renvoie aussi vers cette page. Les textes sont dans `site/src/i18n-v9.js`.

### Modèle financier modifiable (offres Essentiel, Expert et Plan bancable)

`node scripts/model/make.mjs commande.json sortie.xlsx` fait tourner le moteur du planificateur sur une à trois variantes et écrit un classeur Excel dont chaque chiffre est une formule : synthèse comparée, un onglet Plan par variante (hypothèses, quatre issues, budget détaillé ligne par ligne), un onglet Trésorerie par variante (mois par mois, pour chaque issue) et les sources. La commande suit `scripts/model/example.fr.json` : langue, client, référence, relecteur, date des prix, seconde monnaie, et pour chaque variante les réglages du planificateur (`crop`, `capital` ou `mode: "crop"` avec `area`, `water`, `start`, `land`, `market`, `familyLabour`, `system`, `priceXafKg` quand la culture n’a pas de prix de référence). Seules les cultures de saison sont prises en charge (tomate, haricot vert, poivron, piment, concombre, courgette).

Avant toute livraison, recalculer le classeur (Excel, ou LibreOffice en mode sans interface) puis lancer `python3 scripts/model/check_model.py sortie.xlsx` : le contrôle compare le budget, les marges des quatre issues, la trésorerie, le besoin maximal et les seuils d’équilibre avec les chiffres du moteur, écrits à côté dans `sortie.engine.json` (fichier interne, à ne pas envoyer au client). Python 3 et openpyxl sont nécessaires.

## Veille quotidienne

Chaque nuit à 01 h 30 UTC, le flux `.github/workflows/veille.yml` lance `scripts/veille/collect.mjs` : 23 sources (recherches Google Actualités en français et en anglais, flux de TechCabal, Disrupt Africa, AgFunder, How We Made It in Africa, Investir au Cameroun, The New Times…), filtrées par mots-clés agricoles et par pays (Cameroun et CEMAC, Rwanda, Kenya, Afrique), sans réseaux sociaux, 25 articles au plus par source. Le résultat est écrit sur la branche `veille-data` (`veille/AAAA-MM-JJ.json` et `veille/latest.json`, 90 jours gardés), que Vercel ne déploie pas. La liste des sources est dans `scripts/veille/sources.json`. Chaque matin, une session de veille lit ce fichier, vérifie les sources, alimente la bibliothèque de faits et propose trois sujets ; rien n’est publié sans validation.

## Base de données

PostgreSQL (Neon, relié au projet Vercel). Le schéma évolue uniquement par migrations versionnées.

### Migrations

Chaque fichier `db/migrations/NNNN_nom.sql` est appliqué une seule fois, dans l’ordre, à l’intérieur d’une transaction, puis inscrit dans `schema_migrations` avec son empreinte SHA-256. Un verrou consultatif empêche deux déploiements de migrer en même temps. Une migration déjà appliquée ne se modifie jamais : toute évolution est un nouveau fichier, et un fichier modifié après coup arrête la migration. À la construction (`npm run build`), une base injoignable laisse passer le déploiement, mais une migration en échec l’arrête : une version du code ne part jamais en ligne sur une base qui ne lui correspond pas. `npm run db:migrate` applique à la main, `node scripts/migrate.mjs --status` liste ce qui est appliqué et ce qui attend.

### Modèle

| Table | Rôle |
|---|---|
| `contacts` | Une fiche par personne, clé : l’adresse e-mail normalisée. |
| `contact_inquiries`, `demo_requests`, `quote_requests`, `report_requests`, `newsletter_subscribers` | Les envois des formulaires. Chacun porte `contact_id`, renseigné par un déclencheur de la base : aucun envoi ne reste orphelin, quel que soit le code qui l’écrit. |
| `notes` | Notes internes sur une personne (`person`) ou un envoi (`message`, `demo`, `quote`, `report`, `newsletter`). |
| `admin_users` | Comptes de l’administration, rôles `owner`, `editor`, `viewer`, identifiant facultatif et empreinte scrypt du mot de passe. Jamais supprimés, désactivés. Un déclencheur garde toujours au moins un propriétaire actif. |
| `admin_login_tokens`, `admin_sessions` | Liens de connexion à usage unique et sessions. Seules les empreintes SHA-256 des secrets sont stockées. |
| `admin_passkeys`, `admin_webauthn_challenges` | Clés d’accès des administrateurs (clés publiques seulement, révocables) et leurs défis à usage unique. |
| `audit_log` | Journal des connexions et des modifications. Ajout seulement : un déclencheur refuse toute modification ou suppression. Les changements de statut y sont écrits par déclencheur, avec l’administrateur qui agit ou `console` pour un changement fait en SQL. |
| `rate_limits`, `schema_migrations` | Compteurs anti-abus (adresses réseau hachées) et versions du schéma. |
| `request_contexts` | Provenance de chaque demande : pays, région, ville, appareil, navigateur, système, page, première page, site d’origine, campagne. Reliée à chaque envoi (`context_id`) ; la fiche de la personne prend le dernier pays et la dernière ville. |
| `newsletter_issues`, `newsletter_issue_articles` | Éditions (quotidienne, hebdomadaire ou manuelle), leurs articles tels qu’envoyés, compteurs de destinataires, d’envois, d’échecs et de clics. |
| `newsletter_deliveries`, `newsletter_clicks` | Une ligne par e-mail à un abonné (confirmation, rappel, bienvenue, édition) avec son état et ses tentatives ; une ligne par clic. Compteurs tenus par déclencheur. |
| `email_messages` | Journal de chaque e-mail envoyé par la plateforme : catégorie, destinataire, objet, enregistrement lié, réponse du serveur de messagerie. |
| `documents`, `document_events` | Chaque PDF généré (l’exemplaire envoyé conservé à l’octet près) et sa vie : généré, envoyé, téléchargé, ouvert pour examen. |
| `planner_runs` | Usage anonyme du Planificateur de saison. |

Vues : `admin_inbox` (tous les envois sous une forme commune, avec le pays vu par le réseau), `admin_contacts` (fiches avec leur nombre de demandes et leur intérêt), `contact_timeline` (tout ce qui s’est passé avec une personne : formulaires, e-mails, newsletters, clics, documents, notes) et `contact_engagement` (score : devis 30, démonstration 25, rapport 20, message 15, abonnement confirmé 10, 3 par clic jusqu’à 30, 10 si actif ces 30 derniers jours ; chaud à partir de 50, tiède à partir de 25). Fonctions : `erase_contact(id)` pour le droit à l’effacement (données personnelles remplacées partout, notes supprimées, fait conservé au journal) et `purge_expired()` pour le ménage des liens, sessions et compteurs expirés. Statuts des formulaires : `NEW`, `CONTACTED`, `IN_PROGRESS`, `COMPLETED`, `ARCHIVED`. Les listes déroulantes sont stockées sous forme de codes indépendants de la langue (par exemple `subject = PILOT`).

## Administration

L’espace `/admin` (non indexé, hors du plan du site et du cache hors ligne) s’appuie sur un seul point d’accès, `/api/admin`.

* Connexion sans mot de passe : l’adresse saisie reçoit un lien personnel valable 15 minutes, une seule fois. La réponse est identique pour une adresse inconnue. Le lien porte le secret après `#`, que les navigateurs n’envoient pas aux serveurs : les outils de messagerie qui ouvrent les liens ne peuvent pas le consommer.
* Clés d’accès (WebAuthn) : une fois connecté, chaque administrateur ajoute ses appareils dans « Mon compte » (Face ID, Touch ID, Windows Hello ou une clé de sécurité), puis se connecte en un geste, sans e-mail. Seule la clé publique est gardée (`admin_passkeys`) ; la partie de confiance est l’hôte de `SITE_URL`, la vérification de l’utilisateur est exigée, chaque défi sert une fois en 5 minutes (`admin_webauthn_challenges`) et une clé peut être retirée à tout moment. Bibliothèque : `@simplewebauthn/server` ; côté navigateur, du JavaScript sans dépendance.
* Identifiant et mot de passe : un propriétaire crée un membre dans « Équipe » avec un identifiant facultatif (`username`) et un mot de passe provisoire, affiché une seule fois avec un message prêt à transmettre. Le membre se connecte avec l’identifiant ou l’adresse et le mot de passe, doit choisir le sien (12 caractères au moins, ni trivial, ni l’adresse, ni l’identifiant) avant toute autre action, puis peut ajouter une clé d’accès. Seule une empreinte scrypt est gardée (sel de 16 octets, N=32768, r=8, p=1), comparée en temps constant ; un identifiant inconnu coûte le même temps et reçoit la même réponse. Dix mots de passe faux bloquent un identifiant pendant 15 minutes, depuis n’importe quel réseau. Un propriétaire peut attribuer un nouveau mot de passe provisoire, ce qui ferme les sessions du membre ; changer son propre mot de passe ferme ses autres sessions.
* Le lien de l’adresse du site elle-même (`CONTACT_EMAIL`) part aussi vers les boîtes de secours, `ADMIN_LOGIN_BACKUP_EMAIL` ou à défaut `CONTACT_NOTIFICATION_EMAIL`, car un message envoyé d’une boîte à elle-même peut ne jamais atteindre sa boîte de réception.
* Session dans un cookie `__Host-` `HttpOnly`, `Secure`, `SameSite=Strict`. Ouverte avec une clé d’accès : 30 jours au plus, fermée après 7 jours sans activité. Ouverte par mot de passe ou par lien e-mail : 12 heures au plus, fermée après 2 heures sans activité. Révocable depuis « Mon compte ». Retirer l’accès d’une personne ferme ses sessions.
* Toute modification exige l’en-tête `X-DJ-Admin` et l’origine du site (protection CSRF), un corps JSON, un rôle suffisant et des données validées (Zod). Demandes de lien limitées par adresse réseau et par adresse e-mail.
* Rôles : `viewer` lit ; `editor` change les statuts, écrit des notes et exporte ; `owner` gère aussi l’équipe, le journal, la page base de données et l’effacement.
* Pages : tableau de bord (demandes, newsletter, documents, Planificateur, e-mails, pays, personnes à recontacter en priorité), demandes (tous formulaires, filtres, recherche, pays), fiche d’une demande (statut, notes, historique, provenance, autres demandes de la personne ; pour un rapport ses exemplaires PDF, leur traçabilité et ses e-mails ; pour un abonné les lettres reçues et les liens ouverts), contacts (score), fiche d’une personne (chronologie complète, score, lieux et appareils), newsletter (éditions, file, envoi immédiat, composition d’une édition, aperçu dans les deux langues), abonnés, documents PDF, statistiques du Planificateur, e-mails envoyés, équipe, journal, base de données (tables, tailles, versions du schéma), mon compte (sessions).
* Exports CSV pour tableur : UTF-8 avec BOM, formules neutralisées, chaque export inscrit au journal.
* Le premier propriétaire est l’adresse publique `franck.djandja@djalumo.com`. `ADMIN_OWNER_EMAIL` (liste séparée par des virgules) ajoute ou rétablit des propriétaires à chaque déploiement.
* Les rapports PDF se décident toujours depuis le lien d’examen reçu par e-mail, qui génère et envoie le document : l’administration les affiche sans changer leur statut.

## Contenu et langues

Chaque texte visible se trouve dans `site/src/i18n.js`, en deux objets parallèles : `en` (référence) et `fr`. Pour ajouter le swahili, copier l’objet `en` sous le nom `sw`, le traduire et ajouter un bouton au sélecteur de langue. Les modèles de contenu (solutions, modules, sources de données, indicateurs, feuille de route, jalons) sont des tableaux du même fichier et pourront plus tard venir d’un CMS sans tête.


### Actualités

Chaque publication de la page LinkedIn devient un article daté du site, en anglais et en français, à `/insights/<identifiant>` et `/fr/insights/<identifiant>`. Les articles sont écrits dans `site/data/insights.txt` : une ligne `@@ identifiant|date|rubrique anglaise|rubrique française|visuel|page liée`, deux lignes `T:` (titres), deux lignes `S:` (résumés), puis `EN:` et `FR:` suivis des paragraphes séparés par une ligne vide, et des lignes `SRC: source anglaise|source française|adresse` facultatives. Le visuel est `site/img/insights/<identifiant>.webp` (864 × 1080) et l’image de partage `site/img/insights/<identifiant>-share.jpg` (1200 × 627). La construction refuse un article incomplet ou sans visuel. Chaque article reçoit ses données structurées `Article`, son fil d’Ariane, sa date dans le plan du site et sa propre image d’aperçu.

### Démonstration

La page Démo montre une vidéo du Planificateur de saison, enregistrée sur le site lui-même en anglais et en français. Chaque langue a deux versions dans `site/img/demo` : `planner-demo-<langue>.mp4` pour ordinateur (1920 × 1080) et `planner-demo-<langue>-m.mp4` pour téléphone (828 × 1792, format portrait), chacune avec son image d’attente en `.jpg`. Le navigateur choisit la version selon la largeur de l’écran, et la vidéo est dimensionnée pour tenir entière dans la hauteur de la fenêtre.

L’accueil montre une courte boucle silencieuse de trente secondes, `planner-teaser-<langue>.mp4` (1280 × 720) et `planner-teaser-<langue>-m.mp4` pour téléphone (1170 × 1464), qui renvoie vers la page Démo. Elle ne joue que lorsqu’elle est visible, et reste à l’arrêt si le visiteur a demandé moins d’animations ou l’économie de données. L’application Android n’embarque pas les vidéos.

## Moteurs de recherche

Chaque page existe en anglais à `/page` et en français à `/fr/page` ; l’adresse fixe la langue, et un visiteur qui a déjà choisi une langue y est conduit. La construction exécute le script du site dans jsdom pour écrire l’en-tête, le texte de la page et le pied de page dans chaque fichier HTML : les moteurs de recherche et les aperçus de liens lisent ainsi le contenu sans exécuter le script ; la carte du monde, le dessin le plus lourd, reste dessinée par le navigateur. Les titres et descriptions viennent de `site/src/i18n-seo.js`. Chaque page porte son adresse canonique, des liens `hreflang` vers les deux langues et des données structurées décrivant l’organisation, son fondateur, le site et la page. Le fondateur a sa propre page à `/founder` (une `ProfilePage` avec ses articles), et chaque article est signé d’un lien vers elle, pour qu’une recherche sur son nom trouve le site. Le plan du site liste chaque adresse avec son équivalent dans l’autre langue. Pour prouver la propriété du site à Google Search Console ou à Bing Webmaster Tools par une balise HTML, placer le code qu’ils donnent dans `GOOGLE_SITE_VERIFICATION` ou `BING_SITE_VERIFICATION` puis redéployer ; un enregistrement DNS sur `djalumo.com` convient aussi et ne demande aucun changement ici.

Les guides des cultures, à `/crops` et `/crops/<culture>`, sont écrits par la construction à partir du moteur lui-même : `guideData()` dans `site/build.mjs` exécute le Planificateur de saison une fois par culture sur un hectare de référence dans la zone de Foumbot (terrain loué, main d’œuvre payée, motopompe pour les légumes, pluie seule pour les cultures longues, démarrage au mois le moins risqué), et `site/src/guides.js` présente le budget, le calendrier, les rendements, le prix d’équilibre, les risques et les sources de la base de connaissances. Les chiffres suivent donc la base de connaissances, et un guide ne contredit jamais le planificateur. Les textes sont dans `site/src/i18n-guides.js` ; chaque guide ajoute un fil d’Ariane à ses données structurées et renvoie au planificateur avec la culture sélectionnée (`/planner?crop=<culture>`).

## Mesure d’audience

`window.DjalumoAnalytics` met en file les événements : `page_view`, `cta_click`, `planner_run`, `planner_tab`, `planner_window`, `map_select`, `map_layer`, `arch_select`, `persona_select`, `form_submitted`, `form_invalid`, `form_error`, `language_change`. Rien n’est envoyé tant qu’aucun fournisseur n’est configuré. Pour en brancher un autre :

```js
DjalumoAnalytics.use({ track: (e) => monFournisseur.capture(e.name, e.props) });
```

En activant un fournisseur, ajouter son domaine à la politique de sécurité du contenu dans `vercel.json` et utiliser un bandeau de consentement là où la loi l’exige (GA4 dans l’Union européenne, par exemple). Plausible n’utilise pas de cookies.

## Tests

```bash
npm test                                                   # tests de validation et des points d’accès
TEST_DATABASE_URL=postgres://... npm test                  # ajoute les tests d’intégration PostgreSQL
npm run check:reports                                      # contrôle complet des rapports PDF
```

Deux contrôles programmés surveillent le site en ligne. `.github/workflows/site-check.yml` vérifie que le HTTP simple est redirigé vers HTTPS, que les en-têtes de sécurité sont envoyés, que la page d’erreur répond 404 et que Web Analytics est activé. `.github/workflows/link-check.yml` tourne chaque lundi, parcourt les pages du plan du site et n’échoue que sur un lien cassé à l’intérieur du site ; une source extérieure qui ne répond pas est signalée comme avertissement, car beaucoup d’hébergeurs refusent les requêtes venant des serveurs de GitHub.

L’accessibilité est contrôlée avec axe (WCAG 2.1 AA) sur chaque page, en largeur ordinateur et téléphone. Les tableaux et graphiques qui défilent sur le côté deviennent des régions nommées que le clavier atteint (`scrollRegions()` dans `site/src/core.js`), et les titres se suivent sans sauter de niveau.

`npm run check:reports` construit le rapport PDF pour environ 120 choix de visiteurs (toutes les cultures et leurs produits, les deux langues, des budgets de 1 000 USD à 5 millions USD, plusieurs devises, les modes d’irrigation, le plein champ, l’ombrière et la serre, des noms et des lieux très longs) et échoue si une page montre un défaut : rapport qui ne se construit pas, page hors A4, texte hors des marges ou sur un autre texte, valeur vide ou cassée, caractère absent de la police. Il demande `pdftotext` (poppler) et le module Python `fonttools`. Il tourne aussi sur GitHub à chaque changement du rapport, du moteur ou de ses données (`.github/workflows/report-check.yml`) ; un échec est signalé par courrier électronique au propriétaire du dépôt.

## Version d’aperçu en un seul fichier

`npm run build:artifact` produit une version du site en un seul fichier, utilisée pour les aperçus privés. Dans cette version, les formulaires sont enregistrés dans le stockage propre de l’aperçu au lieu de `/api`.

## Application Android

L'application est construite avec Capacitor 8 à partir des mêmes sources que le site. `node site/build.mjs --target=android` écrit dans `android-www/` une version hors connexion : une seule page avec des routes par ancre, et tous les scripts, styles, cartes et photographies inclus, afin que le Planificateur de saison fonctionne sans réseau. `npx cap sync android` la copie dans le projet natif `android/`.

| Élément | Valeur |
| --- | --- |
| Identifiant de l'application | `com.djalumo.agro` (définitif une fois publié sur Google Play) |
| Version minimale d'Android | Android 7.0 (API 24), API cible 36 |
| Formulaires et rapports | Envoyés à `APP_SITE_URL` (par défaut `https://agro.djalumo.com`) ; l'API accepte l'origine de l'application `https://localhost` et lui répond avec les en-têtes d'accès croisé |
| Liens externes | Ouverts dans le navigateur du téléphone |
| Bouton retour | Ferme la visionneuse, la fenêtre ou le menu ouvert, puis revient aux pages précédentes, puis quitte l'application |

L'application a sa propre interface, écrite dans `site/src/app.js` et `site/src/app.css` et incluse uniquement dans la version Android : un accueil construit autour d'une question (combien voulez-vous investir), un plan de saison en trois étapes (budget, culture, conditions) qui montre pour chaque culture la surface couverte par le capital, le prix de vente nécessaire pour couvrir les coûts et le risque, le plan complet avec ses onglets, les plans enregistrés sur le téléphone, la carte des corridors, les preuves de terrain et le reste du projet dans Plus. Elle utilise le même moteur, la même base de connaissances et les mêmes textes que le site, en anglais et en français, avec la police Manrope incluse pour un usage hors connexion.

Le SDK Android n'est pas nécessaire sur un ordinateur personnel : le flux `.github/workflows/android.yml` lance les tests, construit la version hors connexion et l'APK sur GitHub, puis publie la version de test comme préversion nommée d'après la branche (`android-main`, `android-android`). Lorsque les secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` et `ANDROID_KEY_PASSWORD` sont définis dans le dépôt, le même flux produit aussi le paquet signé (AAB) pour Google Play. La variable `APP_SITE_URL` du dépôt dirige l'application vers le nom de domaine propre dès qu'il existe.

Les icônes, les écrans de démarrage et les visuels Google Play sont générés depuis `brand/` avec `node scripts/android/icons.mjs` (après `npm install --no-save sharp`). Si Cloudflare Turnstile est activé, ajoutez `localhost` aux noms d'hôte du widget pour que l'application passe la vérification de sécurité ; sinon l'application propose d'envoyer le formulaire depuis le site.

## Planificateur de saison : méthode et données

Le planificateur répond à une question pour un producteur ou un investisseur : que devient ce capital en une saison de cette culture, ici, à partir de cette date ?

**Méthode, dans l’ordre** (`site/src/engine.cjs`) :

1. Calendrier : pépinière, repiquage ou semis direct, floraison, première et dernière récolte.
2. Bilan hydrique (FAO-56) : évapotranspiration de référence par Hargreaves à partir du climat mensuel de Foumbot, coefficients culturaux sur quatre stades, pluie efficace (formule FAO/AGLW), besoin d’irrigation.
3. Réponse du rendement à l’eau (FAO-33) : le rendement baisse avec la part du besoin que l’option d’eau choisie ne couvre pas.
4. Saison : une culture dont le besoin est surtout couvert par la pluie utilise les références de saison des pluies ; sinon celles de saison sèche irriguée.
5. Coûts par hectare selon l’itinéraire standard : intrants × prix unitaires, main d’œuvre × salaire, services, coûts de l’eau. L’équipement qui dure plusieurs saisons est acheté au départ et réparti sur sa durée de vie dans la marge.
6. Dimensionnement : la plus grande parcelle dont les coûts et l’équipement tiennent dans le capital après une réserve de 10 % (bissection exacte), ou le capital nécessaire pour une surface donnée.
7. Quatre issues, d’une bonne récolte à l’échec, avec rentabilité sur les coûts, rendement et prix d’équilibre, et marge pondérée par les risques.
8. Risques de la période : eau, chaleur à la floraison, pression des maladies selon la pluie, niveau de prix à la récolte ; le même calcul pour les douze mois de démarrage.

**Systèmes de production.** Les six cultures à cycle court peuvent être planifiées sous serre (toit en plastique, murs en filet anti insectes), et la tomate sous maison filet. Une nouvelle structure compte un nombre entier de modules de 240 m² ; son armature (10 ans) et sa couverture (4 ans) sont achetées au départ et imputées pour les saisons que le plan utilise. Une structure déjà construite n’est pas rachetée : le plan la cultive entière ou pour la part que le capital permet, considère son goutte à goutte comme installé sauf indication contraire, et n’ajoute que les réparations choisies (nouvelle couverture au prix de référence, autres réparations au devis du producteur, imputées sur quatre ans). Chaque structure porte un coût d’entretien d’environ 0,26 FCFA par m² et par jour, tiré de l’enquête de coûts du ministère espagnol de l’Agriculture sur les serres d’Almería. Les journées sont plus chaudes à l’intérieur (4 °C sous filet, mesuré en Tanzanie ; 5 °C sous serre ventilée, une hypothèse). Aucune pluie n’atteint une culture sous serre, arrosée au goutte à goutte, et la pression des maladies liées à la pluie baisse d’un niveau. Les rendements viennent d’essais et de chiffres nationaux sous abri (Kenya, Tanzanie, Ghana, Mayotte, Maroc, Tunisie, et Espagne pour la courgette) ; la tomate, les piments et le haricot vert suivent des récoltes plus longues sous serre, sur lesquelles leur entretien et leur protection sont prolongés (`data/research/protected.json`).

**Préparation du terrain.** Elle se fait à la main ou avec des machines louées (défrichage, labour, billons ou planches). Une étape mécanisée garde un dixième de son travail manuel et paie chaque opération à l’hectare, au prix de référence d’un budget camerounais ou au devis du producteur. Les machines sont suggérées quand l’étape la plus chargée qu’elles peuvent reprendre demanderait plus de 15 ouvriers le même jour (`data/research/machinery.json`).

**Données** (`data/research/`, intégrées à `site/data/kb.json` par `scripts/kb/build_kb.py`) :

| Culture | Itinéraire | Rendements | Prix à la récolte |
| --- | --- | --- | --- |
| Tomate | Fiche et budget MINADER 2024 pour le Cameroun, essais à Dschang et à l’Est | Fourchettes MINADER par saison | 275 FCFA/kg bord champ (Dschang 2024), indice saisonnier tiré d’observations de marché datées 2017 à 2026 |
| Haricot vert, poivron, concombre, courgette | Fiche camerounaise et enquête de Foumbot pour le poivron ; guides COLEAD, PROTA, AVRDC, du Kenya et du Bénin | Moyennes nationales du Cameroun quand elles existent, références régionales sinon | Aucun prix bord champ publié au Cameroun : le producteur saisit son prix attendu et voit d’abord le prix d’équilibre |

Les prix des intrants viennent du budget tomate du MINADER 2024, de l’enquête du MINADER sur les marchés d’intrants de la Région de l’Ouest (Foumbot, 4e trimestre 2022), des prix du carburant en vigueur en octobre 2026 et, faute de prix camerounais, d’annonces signalées des marchés voisins. Les taux de change sont ceux de la BCEAO au 16 octobre 2026.

**Règles.** Chaque valeur porte les identifiants de ses sources, affichés à l’écran à côté de chaque ligne de budget et de chaque étape. Les valeurs calculées sont signalées comme dérivées. Les valeurs sans source sont des hypothèses de Djalumo Agro, listées dans l’onglet Sources. Un prix manquant n’est jamais deviné : la ligne garde sa quantité, coûte zéro et est signalée pour un devis local. La confiance est indiquée par culture et par bloc de données.

Pour mettre les données à jour : modifier ou compléter les notes de recherche, ajuster `scripts/kb/build_kb.py`, puis lancer `python3 scripts/kb/build_kb.py` et `npm test`.

## Système graphique (v4) et carte mondiale

L’interface adopte une lecture émeraude épurée : une page vert émeraude clair (`#EDF6F1`), des bandeaux émeraude profond (`#0A3D2E`) pour l’en-tête, les ouvertures de page, la carte de la lettre d’information et le pied de page, des surfaces blanches aux ombres douces, et un seul accent doré pour la zone de production. Aucune étiquette, aucun numéro ni aucun trait au-dessus des titres. La police est celle de chaque plateforme : SF Pro sur les appareils Apple, Segoe UI sous Windows, Roboto sous Android ; le site se lit comme une application native et ne charge aucune police web. Tous les jetons sont en tête de `site/src/styles.css`.

La carte mondiale (`site/src/world.js`) dessine les terres en points à partir de Natural Earth 1:110m ; les points sont des traits de longueur nulle, ils gardent donc leur taille à tout niveau de zoom, et les contours apparaissent quand on zoome. Les corridors sont de deux natures, signalées partout : **flux actuels** (Cameroun et Afrique centrale, flux de marché documentés) et **corridors d’export visés** (l’objectif de Djalumo Agro, pas des ventes actuelles). Les routes maritimes suivent des points de passage indicatifs sur les routes habituelles (golfe de Guinée, Canaries, Gibraltar ou la Manche, cap de Bonne-Espérance, canal du Mozambique, détroit de Malacca) ; les distances sont des longueurs orthodromiques entre ces points et les jours de mer supposent 14 nœuds, hors escales et transbordements. Régénérer avec `npm run geo:world`.

Chiffres sourcés de la carte : trafic des ports du Cameroun en 2025 et part de Douala (ministère des Transports via EcoMatin, janvier 2026), tirant d’eau de Kribi (WFP Logistics Cluster), exportations de bananes en 2024 (Assobacam via Business in Cameroon), flux régionaux de légumes vers le Gabon, la Guinée équatoriale, la Centrafrique et le Tchad (Afrik.com, octobre 2026) et corridor Transcameroun (Business in Cameroon, mai 2026).

## Preuves terrain (v3)

`data/field/manifest.json` relie chacune des 73 photographies à son fichier d’origine, à sa planche et à sa lettre. Les huit planches et leurs légendes viennent du Rapport de concept et de conception produit ; les photographies d’archives ont leur propre légende. Les phases sont attribuées d’après les descriptions du fondateur ; les dates proviennent des métadonnées des fichiers lorsqu’elles y figurent et sont présentées comme telles. Pour reconstruire les images à partir des originaux : `npm run photos -- <dossier des originaux>`.

## Honnêteté des données

Le site ne présente jamais de données simulées comme réelles. Le Planificateur de saison affiche ses sources, ses valeurs dérivées et ses hypothèses, et laisse le prix vide quand aucune référence fiable n’existe. Les taux de change sont fixes, pas en temps réel. Les statistiques citées renvoient à leurs sources.

## Avant la mise en ligne

* Confirmer les coordonnées à publier (adresse électronique, téléphone), le cas échéant.
* Créer la structure juridique et la nommer dans la politique de confidentialité.
* Valider le registre et les légendes des photographies.

© 2026 Djalumo Agro. Tous droits réservés.
