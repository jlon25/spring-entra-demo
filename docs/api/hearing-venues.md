# API des lieux d’audition

## Portée validée

Le 30 novembre 2026, l’utilisateur a retenu **le libellé uniquement** pour la première version du référentiel des lieux. Le profil `postgres` est requis. Ces lieux désignent les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes seront traités séparément, plus tard, pour préparer le calcul des trajets ; ils ne sont pas enregistrés dans ce référentiel.

Cette tranche permet de créer, consulter et modifier un lieu. L’identifiant et la version sont techniques. Aucune adresse, coordonnée, capacité, disponibilité, réservation de salle, activation, suppression ou recherche de trajet n’est ajoutée. Aucune entité personne autonome n’est réintroduite.

## Contrat HTTP

| Route | Permission | Résultat |
| --- | --- | --- |
| `GET /api/hearing-venues` | `hearing-venues.read` | `200`, liste triée par libellé puis identifiant |
| `GET /api/hearing-venues/{id}` | `hearing-venues.read` | `200` ou `404` |
| `POST /api/hearing-venues` | `hearing-venues.write` | `201`, représentation créée et en-tête Location |
| `PUT /api/hearing-venues/{id}` | `hearing-venues.write` | `200`, représentation mise à jour ; `404` si absent, `409` si version périmée |

Exemple fictif de création :

```json
{"label":"Lieu fictif A"}
```

Réponse :

```json
{"id":"11111111-1111-4111-8111-111111111111","label":"Lieu fictif A","version":0}
```

Pour modifier, transmettre `label` et la `version` réellement lue. L’UUID généré par le backend reste stable lors d’un changement de libellé. La version est un entier 64 bits, initialement zéro, et s’incrémente à chaque modification acceptée.

Le libellé est obligatoire, normalisé par suppression des espaces de bord (`String.strip`) et limité à 120 unités UTF-16. Choix technique cohérent avec les types : **les libellés ne sont pas uniques** ; deux lieux peuvent avoir le même libellé mais des UUID différents. Aucune fusion de lieux n’est déduite de leur texte. Si leur distinction visuelle devient insuffisante, préciser le modèle avant d’ajouter des informations ou une règle d’unicité.

Seuls les champs prévus sont acceptés. Les champs inconnus (dont une adresse non prévue), UUID invalides, valeurs mal typées et versions absentes/négatives sont refusés. Les erreurs de validation utilisent `400 application/problem+json`, avec des erreurs de champ lorsque possible et sans valeur rejetée.

## Sécurité et concurrence

Un JWT absent ou invalide produit `401` ; un droit insuffisant produit `403`. Les droits des types et `api.read` ne donnent pas accès aux lieux. Le droit d’écriture n’implique pas celui de lecture. Les autres routes/méthodes restent refusées par défaut ; aucune route DELETE n’est introduite.

La modification SQL compare atomiquement UUID et version. Si la ressource existe mais a changé, l’API retourne `409` ; le client conserve le brouillon et propose un rechargement explicite, sans réessayer silencieusement avec une version plus récente. Une ressource absente produit `404`.

Les libellés saisis restent des données métier : changer la langue de l’interface ne les traduit pas.

## Stockage et reprise

V5 crée `hearing_venue` et accorde SELECT, INSERT et UPDATE au compte applicatif, sans DELETE ni droit DDL. V1 à V4 et les types d’audition sont conservés. Aucun changement de version Java/Spring, Maven, PostgreSQL ou de dépendance n’est requis.

L’utilisateur a confirmé n’avoir jamais déployé l’ancienne PR #32 créant `heard_person`. V5 n’existe pas sur la branche principale avant cette tranche ; elle peut donc créer les lieux sur la base V4 attendue.

Sur une autre base qui aurait malgré tout appliqué l’ancienne V5, arrêter et diagnostiquer la divergence avant migration. Ne pas supprimer de volume, remplacer un checksum ou forcer un `repair` pour accepter deux contenus différents sous V5. Les commits de l’ancienne proposition ne doivent pas être déployés.

Sauvegarder avant mise à jour, conserver `.env` et les volumes puis reconstruire l’API et le frontend. Le simulateur doit aussi être reconstruit pour émettre les nouveaux scopes. Les tests d’intégration utilisent une base isolée fraîche ; ne jamais pointer `TEST_DB_URL` sur la base personnelle de la VM.

## Lieux initiaux

La migration **V6** ajoute les lieux d’organisation suivants : **Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich**. Elle s’applique après V5, y compris sur une installation ayant déjà testé cette PR. V5 n’est pas modifiée.

Pour chaque libellé déjà présent à l’identique, aucun nouveau lieu n’est ajouté et son identifiant, sa version et ses données sont conservés. Les libellés manquants sont ajoutés avec une version initiale zéro. Cette reprise ne crée pas de contrainte d’unicité et ne fusionne pas les doublons existants. Flyway exécute V6 une seule fois : les modifications ultérieures des libellés ne sont pas annulées au redémarrage.

## Limites et suite

Les lieux ne sont pas encore référencés par des auditions : leur intégration viendra dans la tranche de création d’une audition à organiser. Avant cette intégration, définir le cycle de vie et la politique pour un lieu devenu indisponible. L’absence de suppression dans cette première version évite d’introduire une politique destructive non demandée.

Sans localisation géographique, le système ne calcule ni distance ni proximité d’interprète. Ces informations et règles restent à cadrer. Le référentiel ne réserve aucune salle ni aucun créneau.
