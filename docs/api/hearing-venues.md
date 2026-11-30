# API des lieux d’audition

## Portée validée

Le 30 novembre 2026, l’utilisateur a retenu **le libellé uniquement** pour la première version du référentiel des lieux. Le profil `postgres` est requis. Ces lieux désignent les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes seront traités séparément, plus tard, pour préparer le calcul des trajets ; ils ne sont pas enregistrés dans ce référentiel.

Cette tranche permet de créer, consulter, modifier et supprimer un lieu. L’identifiant et la version sont techniques. Aucune adresse, coordonnée, capacité, disponibilité, réservation de salle, activation ou recherche de trajet n’est ajoutée. Aucune entité personne autonome n’est réintroduite.

## Contrat HTTP

| Route | Permission | Résultat |
| --- | --- | --- |
| `GET /api/hearing-venues` | `hearing-venues.read` | `200`, liste triée par libellé puis identifiant |
| `GET /api/hearing-venues/{id}` | `hearing-venues.read` | `200` ou `404` |
| `POST /api/hearing-venues` | `hearing-venues.write` | `201`, représentation créée et en-tête Location |
| `PUT /api/hearing-venues/{id}` | `hearing-venues.write` | `200`, représentation mise à jour ; `404` si absent, `409` si version périmée |
| `DELETE /api/hearing-venues/{id}?version={version}` | `hearing-venues.write` | `204` sans corps ; `400` version absente/invalide/négative, `404` absent, `409` conflit |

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

Un JWT absent ou invalide produit `401` ; un droit insuffisant produit `403`. Les droits des types et `api.read` ne donnent pas accès aux lieux. Le droit d’écriture n’implique pas celui de lecture. Les autres routes/méthodes restent refusées par défaut ; seule la route DELETE documentée ci-dessus est autorisée pour la suppression.

La modification SQL compare atomiquement UUID et version. Si la ressource existe mais a changé, l’API retourne `409` ; le client conserve le brouillon et propose un rechargement explicite, sans réessayer silencieusement avec une version plus récente. Une ressource absente produit `404`.

Les libellés saisis restent des données métier : changer la langue de l’interface ne les traduit pas.

## Stockage et reprise

V5 crée `hearing_venue` et accorde SELECT, INSERT et UPDATE au compte applicatif, sans DELETE ni droit DDL. V7 ajoute le droit DELETE uniquement sur cette table pour le compte applicatif. V1 à V6 restent inchangées et les types d’audition sont conservés. Aucun changement de version Java/Spring, Maven, PostgreSQL ou de dépendance n’est requis.

L’utilisateur a confirmé n’avoir jamais déployé l’ancienne PR #32 créant `heard_person`. V5 n’existe pas sur la branche principale avant cette tranche ; elle peut donc créer les lieux sur la base V4 attendue.

Sur une autre base qui aurait malgré tout appliqué l’ancienne V5, arrêter et diagnostiquer la divergence avant migration. Ne pas supprimer de volume, remplacer un checksum ou forcer un `repair` pour accepter deux contenus différents sous V5. Les commits de l’ancienne proposition ne doivent pas être déployés.

Sauvegarder avant mise à jour, conserver `.env` et les volumes puis reconstruire l’API et le frontend. Le simulateur doit aussi être reconstruit pour émettre les nouveaux scopes. Les tests d’intégration utilisent une base isolée fraîche ; ne jamais pointer `TEST_DB_URL` sur la base personnelle de la VM.

## Lieux initiaux

La migration **V6** ajoute les lieux d’organisation suivants : **Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich**. Elle s’applique après V5, y compris sur une installation ayant déjà testé cette PR. V5 n’est pas modifiée.

Pour chaque libellé déjà présent à l’identique, aucun nouveau lieu n’est ajouté et son identifiant, sa version et ses données sont conservés. Les libellés manquants sont ajoutés avec une version initiale zéro. Cette reprise ne crée pas de contrainte d’unicité et ne fusionne pas les doublons existants. Flyway exécute V6 une seule fois : les modifications ultérieures des libellés ne sont pas annulées au redémarrage.

## Limites et suite

Les lieux ne sont pas encore référencés par des auditions : leur intégration viendra dans la tranche de création d’une audition à organiser. Avant cette intégration, définir le cycle de vie et la politique pour un lieu devenu indisponible. La suppression physique est maintenant disponible. Avant de référencer ces lieux, la future migration des auditions devra établir une clé étrangère restrictive (sans suppression en cascade) et définir le cycle de vie pour un lieu indisponible.

Sans localisation géographique, le système ne calcule ni distance ni proximité d’interprète. Ces informations et règles restent à cadrer. Le référentiel ne réserve aucune salle ni aucun créneau.


## Suppression définitive

La version lue est obligatoire et doit être un entier 64 bits supérieur ou égal à zéro. La suppression compare atomiquement UUID et version ; aucune ligne ne peut être supprimée sur la seule base d’un contrôle préalable. Une version périmée produit `409` : recharger le lieu et demander une nouvelle confirmation. Un lieu absent produit `404`, y compris après une suppression déjà réussie. Aucun JWT produit `401`, un droit insuffisant `403`.

Une violation de clé étrangère (`23503`, ou `23001` pour une référence `RESTRICT`) empêche la suppression et produit un `409` générique, sans divulguer le SQL. Aucun lien d’audition n’existe encore en production : ce mécanisme est vérifié par une table de référence dans la base de test isolée, et ne remplace pas la création des futures contraintes relationnelles. Aucune suppression en cascade n’est introduite.

Cette action est définitive, y compris pour les sept lieux initiaux. V6 étant exécutée une seule fois, un lieu supprimé ne réapparaît pas au redémarrage. Un retour arrière du code ne restaure pas une ligne : utiliser une sauvegarde pour une récupération. Ne pas contourner Flyway ni relancer manuellement V6 pour annuler une suppression.

Références déterminantes pour PostgreSQL 18 : [codes d’erreur](https://www.postgresql.org/docs/18/errcodes-appendix.html) et [gestion des références dans PostgreSQL 18.6](https://github.com/postgres/postgres/blob/REL_18_6/src/backend/utils/adt/ri_triggers.c). `RESTRICT` peut produire `23001` ; les autres erreurs d’intégrité ne sont pas transformées en conflit de référence.
