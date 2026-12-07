# Auditions à organiser — proposition de contrat

## Statut

**Proposition à valider avant implémentation.** Ce document ne décrit ni une API disponible ni une migration exécutée. L’inspection porte sur `master` au commit `e24622ce2d89e1059462cad5a9c419462709d133`.

Références : [modèle métier](../domain/audition-planning.md) et [découpage](../domain/next-slice-auditions.md). Première tranche envisagée : créer, consulter et modifier les attributs d’une audition, sans créneau, intervenant, planning, import, export, suppression ou archivage. Aucune entité personne autonome, identité civile ou date de naissance. Le champ actuellement appelé « numéro personnel » identifie un **dossier dans le système externe** : il est **alphanumérique, de 1 à 10 caractères**. Il reste distinct de l’UID propre à chaque audition.

## Précisions métier validées le 1er décembre 2026

- Le numéro personnel est un numéro de dossier externe alphanumérique de 10 caractères maximum, transporté comme texte pour conserver les zéros initiaux. Plusieurs auditions peuvent partager ce numéro : il n’est pas unique dans la table des auditions.
- La langue de la personne est choisie dans une **liste préexistante fournie par le backend**, ajustable et traduite dans les trois langues de l’interface (DE, FR, IT). Il ne s’agit ni d’un champ libre ni d’une liste codée uniquement dans Angular. La liste initiale nettoyée a été fournie directement dans un message : 86 entrées sont retenues après exclusion de la dernière ligne Mandinka marquée **. Son intégration backend est préparée dans la [PR #36](https://github.com/jlon25/spring-entra-demo/pull/36). Le classeur Excel n’a pas été ouvert.
- Les lieux d’organisation ne doivent plus être supprimés physiquement : l’utilisateur demande une désactivation prenant effet à une date définie et une possibilité de réactivation. Le remplacement de la suppression existante est une évolution séparée ; la réactivation doit elle aussi pouvoir être programmée à une date choisie.

## Décisions encore ouvertes

- **Référentiel des langues** : liste nettoyée reçue (86 entrées), codes locaux et indicatifs facultatifs préparés dans la PR #36 ; identifiant stable, contrat de modification et traitement d’une langue inconnue/non répertoriée à préciser. La liste est ajustable côté backend et ses libellés DE/FR/IT sont des données du référentiel. La langue parlée n’est pas limitée aux trois langues d’interface.
- **Numéro de dossier externe** : la sémantique, le type alphanumérique et la limite de 10 caractères sont validés. L’espace de noms du système source, l’alphabet accepté (ASCII ou Unicode), la sensibilité à la casse et les règles de rapprochement restent à préciser ; ne pas imposer silencieusement une expression régulière ou une conversion de casse. N’utiliser que des exemples fictifs.
- **Informations obligatoires et type inactif** : nullabilité, limites et conservation d’un type devenu inactif ci-dessous sont des propositions à valider.
- **Disponibilité des lieux** : désactivation et réactivation programmables à une date choisie sont validées ; seules les règles calendaires détaillées et les conséquences pour les auditions déjà organisées restent à préciser. Une désactivation ne doit ni supprimer les références ni déplacer automatiquement des auditions.

Les noms JSON, permissions et valeurs par défaut proposés ne deviennent pas des décisions métier par leur présence dans ce document. Les détails d’identification et de gestion du référentiel linguistique doivent être stabilisés avant de figer DTO, schéma et formulaire ; le principe d’une liste backend ajustable et traduite est acquis.

## Attributs proposés

| Propriété | Contrat proposé |
| --- | --- |
| `id` | UUID généré par le backend, stable, en lecture seule. |
| `personalNumber` | Nom JSON encore proposé pour le **numéro de dossier externe** : texte alphanumérique obligatoire, 1 à 10 caractères, zéros initiaux conservés, non unique parmi les auditions. Aucun changement de casse implicite ; alphabet et normalisation à préciser. |
| `officialLanguage` | Valeur exacte FR, DE ou IT, indépendante de la langue d’interface. |
| `personLanguageId` | Proposition de référence par identifiant stable vers une langue de la liste backend ajustable. Les libellés DE/FR/IT viennent du référentiel ; changer la langue d’interface ne change pas la langue choisie. Format de l’identifiant à fixer. |
| `minorityStatus` | MINOR, ADULT ou UNKNOWN, explicitement fourni. |
| `audienceType` | MALE, FEMALE ou UNSPECIFIED, explicitement fourni, sans inférence depuis le genre. |
| `hearingTypeId` | UUID obligatoire d’un type existant ; règle d’activité ci-dessous. |
| `venueId` | UUID obligatoire d’un lieu d’organisation existant, sans confusion avec une résidence d’interprète. |
| `version` | Entier 64 bits non négatif ; zéro à la création, obligatoire en modification. |

Création : les sept attributs métier, sans id ni version. PUT : mêmes attributs et version réellement lue, sans PATCH implicite. Les réponses ajoutent id et version. Champs inconnus, valeurs mal typées et enums inconnus refusés.

**Explication de l’indépendance des auditions** : un même dossier externe peut donner lieu à plusieurs auditions, par exemple un premier entretien puis une audition complémentaire. Chacune peut avoir son propre type, sa langue officielle ou son lieu. Modifier le lieu de la seconde audition ne doit donc pas modifier automatiquement celui de la première. Cette règle porte sur les attributs enregistrés pour chaque audition ; elle n’interdit pas les informations partagées au niveau du dossier, notamment la préférence du défenseur habituel, ni une future action explicite de modification groupée. La correction du numéro de dossier ou d’une information commune devra avoir une portée définie, sans propagation cachée. UNKNOWN ne vaut pas ADULT. Aucun calcul de minorité, seuil légal ou dispense d’interprète n’est déduit.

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

- Création : type existant et actif, lieu existant et utilisable selon les règles de désactivation datée à préciser, langue existante du référentiel backend.
- Modification proposée : conserver un type inchangé désormais inactif reste permis ; choisir un autre type exige un type actif.
- Désactiver un type ne modifie ni ne supprime les auditions existantes.
- Changer les paramètres d’un type, le libellé d’un lieu ou une traduction de langue ne modifie pas automatiquement la version ni la référence linguistique des auditions. La future planification définira relecture et éventuels snapshots.
- UUID, version et écriture comparés atomiquement. Deux modifications de même version ne réussissent pas toutes les deux ; aucune relance silencieuse avec version rechargée.
- Contrôle d’activité et insertion/changement de référence dans la même transaction. Un verrou FOR SHARE sur le type jusqu’au commit est une option à vérifier avec Spring/DB pour sérialiser avec désactivation/suppression ; FOR KEY SHARE seul ne protège pas une modification de l’activité.
- Définir un ordre de verrouillage commun avant le code : références parentes avant écriture de l’audition, types puis lieux, identifiants triés si plusieurs lignes sont concernées. Tester les ordres concurrents ; ne pas annoncer une absence universelle de deadlock.
- Les FK protègent les références en concurrence, sans cascade ni SQL exposé. La suppression physique des lieux devra être interdite par l’évolution séparée de leur cycle de vie, même sans référence ; la désactivation conservera leurs identifiants et dépendances. Une suppression de type référencé doit produire 409. Le handler actuel des lieux existe ; la protection du handler des types doit être complétée et testée.

Une désactivation commise après une création ne l’invalide pas rétroactivement. Un filtre Angular ne remplace pas le contrôle backend.

Sources PostgreSQL 18 déterminantes pour ces recommandations : [verrous de lignes et deadlocks](https://www.postgresql.org/docs/18/explicit-locking.html), [contraintes et clés étrangères](https://www.postgresql.org/docs/18/ddl-constraints.html). La consultation des sources ne prouve pas l’exécution des scénarios proposés.

## Stockage et reprise proposés

Table hearing : UUID primaire, numéro de dossier externe alphanumérique texte de 10 caractères maximum et non unique parmi les auditions, langue officielle, référence à une langue du catalogue backend, minorité, demande d’auditoire, UUID de type et lieu, version bigint. NOT NULL sur les attributs requis proposés, CHECK sur enums fermés et version ≥ 0. Format de l’identifiant linguistique et schéma du référentiel à préciser. Aligner le comptage des 10 caractères et l’alphabet entre backend, base et frontend après choix explicite de ces règles.

FK vers hearing_type, hearing_venue et le futur référentiel des langues, sans cascade. Préserver les identifiants et références lorsque les libellés traduits sont ajustés. Indexer les références utiles ; aucune unicité du numéro de dossier externe parmi les auditions.

Compte applicatif : SELECT, INSERT et UPDATE, sans DELETE ni DDL. Compte migrateur séparé.

V1 à V7 existent déjà sur la branche inspectée. La migration des auditions sera additive et devra préserver les référentiels ; son numéro sera attribué après les évolutions prioritaires des lieux et des langues. V8 n’est pas réservée aux auditions. **Aucune migration n’est livrée ici.** Sauvegarder avant mise à jour ; ne pas éditer les checksums, supprimer les volumes ou utiliser repair pour masquer une divergence. Une base ayant exécuté l’ancienne proposition abandonnée exige un diagnostic spécifique.

## Minimisation et vérifications attendues

Un numéro externe peut permettre un rapprochement : minimisation ne garantit pas anonymisation irréversible. Ne journaliser ni corps de requête, numéro personnel, date de naissance, jeton ou Authorization ; aucune valeur rejetée dans les erreurs. Ne pas stocker durablement les auditions dans le navigateur ni leurs données dans les URL.

Traduire interface et libellés d’enums FR/DE/IT. Les libellés des langues sont fournis dans ces trois langues par le référentiel backend ajustable ; les noms des lieux et numéros de dossier ne sont pas traduits automatiquement. Définir les accès et durées de conservation avant utilisation réelle.

Critères à implémenter, **non exécutés ici** :

- Deux auditions d’un même dossier externe peuvent avoir des types ou lieux distincts ; changer les attributs de l’une ne réécrit pas ceux de l’autre et n’efface pas les règles partagées du dossier.
- Numéro alphanumérique jusqu’à 10 caractères accepté, zéros initiaux conservés ; valeur vide, trop longue ou hors de l’alphabet convenu refusée.
- Langues servies par le backend, ajustables avec libellés DE/FR/IT ; référence inchangée lors d’un changement de langue d’affichage.
- Création/lecture/modification et conflits de versions concurrents.
- Type actif en création/changement ; conservation proposée d’une référence inactive inchangée.
- Désactivation datée d’un lieu, réactivation et références conservées ; suppression physique des lieux interdite après l’évolution dédiée.
- Désactivation/suppression de type concurrente, références protégées, absence de cascade.
- Références linguistiques inexistantes, enums/UUID/types/champs inconnus invalides refusés, selon format d’identifiant et alphabet convenus.
- Permissions read/write distinctes et validation de vrais JWT maintenue.
- Pagination bornée et absence de données exclues dans réponses/logs.
- Migration depuis l’état précédant l’implémentation des auditions préservant les référentiels ; fixtures sans dépendance à l’ordre des classes.

Découpage : contrat documentaire, puis backend PostgreSQL/JWT, puis frontend Angular et parcours réels. Le contrat ne constitue pas une livraison de ces fonctionnalités.


## Référence linguistique retenue le 2 décembre 2026

Cette précision remplace les passages antérieurs présentant la liste ou la forme de la référence linguistique comme encore indéfinies.

La future propriété `personLanguageId` référencera l’UUID d’une **variante linguistique** : langue de base obligatoire et région facultative, via une association possédant son propre identifiant. Elle ne sera pas un couple libre de deux identifiants. Les 86 UUID actuels sont conservés lors de la normalisation ; voir la [décision sur les variantes](../domain/language-variants.md) et le [contrat du référentiel](languages.md).

La création d’une audition ou un changement de variante devra exiger une variante active dont la langue de base est active. Les références historiques restent lisibles après désactivation, sans substitution automatique. Les API et tables d’auditions ne sont toujours pas implémentées dans cette tranche.


### Affichage des associations linguistiques — révision de la PR #40

Le futur champ personLanguageId conserve l’UUID de l’association langue–région. Son libellé sera composé depuis les traductions de la langue et de la région facultative, sans saisie libre sur l’association. Modifier une traduction de référence actualise l’affichage sans changer les identifiants ni les liens des auditions. Cette précision ne crée aucune API ni migration d’auditions.
