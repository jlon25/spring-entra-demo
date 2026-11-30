# Auditions à organiser — proposition de contrat

## Statut

**Proposition à valider avant implémentation.** Ce document ne décrit ni une API disponible ni une migration exécutée. L’inspection porte sur `master` au commit `e24622ce2d89e1059462cad5a9c419462709d133`.

Références : [modèle métier](../domain/audition-planning.md) et [découpage](../domain/next-slice-auditions.md). Première tranche envisagée : créer, consulter et modifier les attributs d’une audition, sans créneau, intervenant, planning, import, export, suppression ou archivage. Aucune entité personne autonome, identité civile ou date de naissance. Le numéro personnel ne constitue pas un numéro de dossier.

## Décisions encore ouvertes

- **Langue de la personne** : choix entre référentiel configurable dans les paramètres et liste standard intégrée soumis à l’utilisateur. Réponse en attente ; aucune option n’est acquise. Catalogue, codification et traitement des langues inconnues/non répertoriées restent à fixer. Cette langue n’est pas limitée à FR/DE/IT.
- **Numéro personnel** : format et espace de noms du système source restent à confirmer. Proposition : texte opaque non unique, conservant les zéros initiaux, maximum 120 unités UTF-16. N’utiliser que des exemples fictifs.
- **Informations obligatoires et type inactif** : nullabilité, limites et conservation d’un type devenu inactif ci-dessous sont des propositions à valider.
- **Lieu indisponible** : une future référence empêchera la suppression ; désactivation et substitution demandent une décision distincte.

Les noms JSON, permissions et valeurs par défaut proposés ne deviennent pas des décisions métier par leur présence dans ce document. Le contrat linguistique doit être stabilisé avant de figer DTO, schéma et formulaire.

## Attributs proposés

| Propriété | Contrat proposé |
| --- | --- |
| `id` | UUID généré par le backend, stable, en lecture seule. |
| `personalNumber` | Texte obligatoire non blanc ; `String.strip`, maximum proposé 120 unités UTF-16, sans changement de casse ni unicité. |
| `officialLanguage` | Valeur exacte FR, DE ou IT, indépendante de la langue d’interface. |
| `personLanguageCode` | Nom provisoire ; type, limites et valeurs à fixer après décision linguistique. |
| `minorityStatus` | MINOR, ADULT ou UNKNOWN, explicitement fourni. |
| `audienceType` | MALE, FEMALE ou UNSPECIFIED, explicitement fourni, sans inférence depuis le genre. |
| `hearingTypeId` | UUID obligatoire d’un type existant ; règle d’activité ci-dessous. |
| `venueId` | UUID obligatoire d’un lieu d’organisation existant, sans confusion avec une résidence d’interprète. |
| `version` | Entier 64 bits non négatif ; zéro à la création, obligatoire en modification. |

Création : les sept attributs métier, sans id ni version. PUT : mêmes attributs et version réellement lue, sans PATCH implicite. Les réponses ajoutent id et version. Champs inconnus, valeurs mal typées et enums inconnus refusés.

Deux auditions du même numéro peuvent porter des besoins différents ; modifier l’une ne modifie jamais l’autre. UNKNOWN ne vaut pas ADULT. Aucun calcul de minorité, seuil légal ou dispense d’interprète n’est déduit.

La demande d’auditoire concerne tous les intervenants présents à terme. Cette tranche enregistre la demande ; elle ne prétend pas vérifier une affectation ou la conformité d’une planification.

## HTTP et autorisations proposés

| Route | Scope proposé | Réponse |
| --- | --- | --- |
| GET /api/hearings?page=0&size=20 | hearings.read | 200, page bornée |
| GET /api/hearings/{id} | hearings.read | 200 ou 404 |
| POST /api/hearings | hearings.write | 201, représentation et Location |
| PUT /api/hearings/{id} | hearings.write | 200, 404 si absent, 409 si version périmée |

Page proposée : `items` (représentations ci-dessus), `page`, `size`, `hasNext`. Page entière ≥ 0 ; taille 1 à 100, défaut 20. Tri technique fixe par UUID, sans prétendre trier par date de création. Ce parcours n’est pas un instantané : les écritures concurrentes peuvent déplacer les résultats entre pages. Une projection plus réduite pourra être retenue avant implémentation si les besoins de liste le permettent.

Aucun filtre spéculatif, export massif ou recherche par numéro personnel dans l’URL. Aucune route DELETE.

JWT absent/invalide : 401 ; scope insuffisant : 403. Lecture et écriture indépendantes ; api.read et scopes des référentiels ne donnent pas accès aux auditions. Méthodes non documentées refusées.

Validation : 400 application/problem+json, erreurs de champ lorsque possible, sans valeur rejetée. Référence inexistante dans le corps : 400 ; ressource de chemin absente : 404. Type inactif en création/changement et version périmée : 409. Aucune trace SQL ni information d’une autre audition dans les erreurs.

## Références et concurrence

- Création : type existant et actif, lieu existant.
- Modification proposée : conserver un type inchangé désormais inactif reste permis ; choisir un autre type exige un type actif.
- Désactiver un type ne modifie ni ne supprime les auditions existantes.
- Changer les paramètres d’un type ou le libellé d’un lieu ne modifie pas automatiquement la version des auditions. La future planification définira relecture et éventuels snapshots.
- UUID, version et écriture comparés atomiquement. Deux modifications de même version ne réussissent pas toutes les deux ; aucune relance silencieuse avec version rechargée.
- Contrôle d’activité et insertion/changement de référence dans la même transaction. Un verrou FOR SHARE sur le type jusqu’au commit est une option à vérifier avec Spring/DB pour sérialiser avec désactivation/suppression ; FOR KEY SHARE seul ne protège pas une modification de l’activité.
- Définir un ordre de verrouillage commun avant le code : références parentes avant écriture de l’audition, types puis lieux, identifiants triés si plusieurs lignes sont concernées. Tester les ordres concurrents ; ne pas annoncer une absence universelle de deadlock.
- Les FK protègent les références en concurrence. Suppression d’un lieu/type référencé : 409, sans cascade ni SQL exposé. Le handler des lieux existe ; la protection du handler des types doit être complétée et testée.

Une désactivation commise après une création ne l’invalide pas rétroactivement. Un filtre Angular ne remplace pas le contrôle backend.

Sources PostgreSQL 18 déterminantes pour ces recommandations : [verrous de lignes et deadlocks](https://www.postgresql.org/docs/18/explicit-locking.html), [contraintes et clés étrangères](https://www.postgresql.org/docs/18/ddl-constraints.html). La consultation des sources ne prouve pas l’exécution des scénarios proposés.

## Stockage et reprise proposés

Table hearing : UUID primaire, numéro personnel texte non unique, langues, minorité, demande d’auditoire, UUID de type et lieu, version bigint. NOT NULL sur les attributs requis proposés, CHECK sur enums fermés et version ≥ 0. Représentation de la langue de la personne en attente. Aligner limites SQL et Java : PostgreSQL ne compte pas les caractères comme des unités UTF-16.

FK vers hearing_type et hearing_venue, ON DELETE RESTRICT sans cascade. Indexer ces références pour les contrôles de suppression ; aucune unicité du numéro personnel.

Compte applicatif : SELECT, INSERT et UPDATE, sans DELETE ni DDL. Compte migrateur séparé.

V1 à V7 existent déjà. Une future V8 additive devra préserver les référentiels. **Aucune migration n’est livrée ici.** Sauvegarder avant mise à jour ; ne pas éditer les checksums, supprimer les volumes ou utiliser repair pour masquer une divergence. Une base ayant exécuté l’ancienne proposition abandonnée exige un diagnostic spécifique.

## Minimisation et vérifications attendues

Un numéro externe peut permettre un rapprochement : minimisation ne garantit pas anonymisation irréversible. Ne journaliser ni corps de requête, numéro personnel, date de naissance, jeton ou Authorization ; aucune valeur rejetée dans les erreurs. Ne pas stocker durablement les auditions dans le navigateur ni leurs données dans les URL.

Traduire interface et libellés d’enums FR/DE/IT, sans traduire numéros externes, codes linguistiques ou libellés métier. Définir les accès et durées de conservation avant utilisation réelle.

Critères à implémenter, **non exécutés ici** :

- Deux auditions du même numéro, avec zéros initiaux, restent indépendantes.
- Création/lecture/modification et conflits de versions concurrents.
- Type actif en création/changement ; conservation proposée d’une référence inactive inchangée.
- Désactivation/suppression concurrente, références protégées, absence de cascade.
- Langues/enums/UUID/types/champs inconnus invalides refusés, selon contrat linguistique à fixer.
- Permissions read/write distinctes et validation de vrais JWT maintenue.
- Pagination bornée et absence de données exclues dans réponses/logs.
- Migration depuis V7 préservant les référentiels ; fixtures sans dépendance à l’ordre des classes.

Découpage : contrat documentaire, puis backend PostgreSQL/JWT, puis frontend Angular et parcours réels. Le contrat ne constitue pas une livraison de ces fonctionnalités.
