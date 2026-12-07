# Langues, régions et associations

## Modèle et source des données

Le référentiel est partagé par les futures auditions et compétences des interprètes. Le schéma PostgreSQL `auditions` est un espace de noms technique, pas une limitation d’usage.

- `language_base` : langue, code local immuable, libellés DE/FR/IT, activation et version.
- `geographic_region` : pays ou zone géographique, code local immuable, libellés DE/FR/IT et version. Pas d’activation des régions dans cette tranche.
- `language_variant` : association avec UUID propre, langue obligatoire, région facultative, code technique, état actif propre et version.

Une association n’a plus de libellé libre éditable. Ses `labels` sont calculés par le serveur depuis les références : **langue (région)**, ou **langue** sans région, indépendamment en allemand, français et italien. Modifier une traduction de référence actualise cet affichage ; UUID, liens et version propre de l’association restent inchangés. Les propriétés historiques `languageTag` et `code` peuvent rester dans les réponses pour identifier les données anciennes, mais ne sont pas saisies dans ce parcours.

Le [modèle partagé](../domain/language-variants.md) distingue région, variante et compétence. Aucun produit cartésien, déduction de dialecte, équivalence linguistique ou compétence automatique n’est créé. L’absence de région est valide.

## Données existantes et migrations

La liste nettoyée fournie par l’utilisateur contient 87 lignes, dont la dernière entrée Mandinka marquée ** est exclue : **86 entrées** sont conservées. Le [CSV de provenance](../data/languages-initial.csv) garde les traductions originales et le rang SourceRow ; le classeur Excel initial n’a pas été ouvert. Anglais (Gambie), Anglais (Nigéria) et Français (Guinée) sont conservés.

V9 a créé ces entrées avec UUID déterministes, codes locaux L001 à L087 sans L044, rang source et indicatifs facultatifs. V10, livrée par la PR #39, a renommé la table et associé langues de base et régions par un mapping explicite. Les entrées personnalisées ont été conservées avec une base propre sans région déduite.

**La révision UX de la PR #40 ne modifie aucune migration V1–V10 et ne supprime aucune donnée.** Les anciennes traductions stockées sur les associations restent conservées pour leur provenance ; elles ne gouvernent plus leur affichage. Elles ne sont pas réécrites en cascade lors d’une modification de référence.

Les anciens indicatifs sont des métadonnées, jamais des règles de rapprochement ou d’éligibilité. Les huit entrées initiales sans rapprochement certain restent L013, L037, L038, L039, L041, L055, L064 et L065. Source utilisée pour les autres indicatifs : [registre IANA des sous-tags linguistiques](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry), version consultée le 18 novembre 2026. Cette révision UX n’ajoute aucune recherche ni nouvelle garantie sur ces valeurs.

## Contrat HTTP

Profil `postgres` requis. Les GET exigent `languages.read` ; les POST et PUT documentés exigent `languages.write`. Les droits restent indépendants et les autres scopes ne les remplacent pas.

### Associations — route historique /api/languages

| Route | Corps ou réponse |
| --- | --- |
| GET /api/languages | Liste complète par défaut, triée par code puis UUID. `?active=true` filtre l’état effectif actif ; `?active=false` l’état effectif inactif. |
| GET /api/languages/{id} | Association ou 404. |
| POST /api/languages | `languageId` obligatoire, `regionId` facultatif ou null. 201 avec représentation et Location. Aucun code, indicatif ou libellé client. |
| PUT /api/languages/{id}/association | `languageId` obligatoire, `regionId` facultatif ou null et `version`. Région absente ou null : retirer la région. |
| PUT /api/languages/{id}/status | `active` booléen et `version`. |

Exemple de création, avec identifiants fictifs à remplacer par ceux des références réellement lues :

```json
{
  "languageId": "10000000-0000-4000-8000-000000000001",
  "regionId": "20000000-0000-4000-8000-000000000001"
}
```

Réponse : `id`, `code`, `languageTag` historique éventuel, `labels: {de,fr,it}` composés, `languageId`, `regionId`, `active`, `effectiveActive` et `version`.

Le serveur génère le code technique des nouvelles associations à partir de leur UUID entier encodé en base 32, préfixé par L et écrit en majuscules : au plus 27 caractères, sans troncature. Les anciens codes et UUID ne changent pas.

**Changement de contrat dans la PR #40** : l’ancien POST avec code/libellés et la création implicite d’une base ne sont plus acceptés. L’ancien PUT `/api/languages/{id}` d’édition libre des libellés est retiré ; modifier la traduction dans le référentiel concerné ou utiliser la route d’association. Reconstruire API et frontend ensemble ; cette nouvelle interface ne doit pas être utilisée avec l’ancienne API.

### Langues de base

| Route | Corps ou réponse |
| --- | --- |
| GET /api/language-bases et GET /api/language-bases/{id} | `id`, `code`, `labels`, `active`, `version`. |
| POST /api/language-bases | `code` et les trois `labels`. |
| PUT /api/language-bases/{id} | Les trois `labels` et `version`. |
| PUT /api/language-bases/{id}/status | `active` et `version`. |

### Régions

| Route | Corps ou réponse |
| --- | --- |
| GET /api/geographic-regions et GET /api/geographic-regions/{id} | `id`, `code`, `labels`, `version`. |
| POST /api/geographic-regions | `code` et les trois `labels`. |
| PUT /api/geographic-regions/{id} | Les trois `labels` et `version`. |

Codes des références : 1 à 64 caractères, premier caractère A–Z, puis A–Z, chiffres, tiret ou underscore ; pas de modification après création. Chaque traduction de référence est obligatoire, non blanche après String.strip et limitée à 160 unités UTF-16. Le libellé composé d’une association peut donc atteindre 323 unités ; il n’est pas soumis à la limite d’un seul libellé de référence.

## États, erreurs et concurrence

`effectiveActive = association.active && langueDeBase.active`

Désactiver le parent n’écrit pas l’état propre des associations. Réactiver le parent ne réactive pas celles désactivées individuellement ; réactiver une association ne force pas le parent. Les références restent lisibles, sans suppression physique. Les futures API d’auditions devront contrôler l’état effectif lors d’une nouvelle sélection ; elles ne sont pas implémentées ici.

Création et réassociation exigent un parent actif. UUID ou corps invalide, référence inexistante, version manquante/négative et champs inconnus sont refusés. Parent inactif, code de référence déjà utilisé ou version périmée : 409. JWT absent/invalide : 401 ; scope insuffisant : 403 ; objet demandé absent : 404. Les opérations non documentées, dont DELETE, restent refusées.

Les écritures sont atomiques et versionnées ; les clés étrangères restent restrictives. Aucune réécriture implicite des autres objets ni réessai automatique sur conflit. Un conflit impose relecture explicite et nouvelle confirmation. Les changements de traduction ou d’état d’un parent ne font pas progresser la version propre de l’association ; ses libellés et son état effectif sont dérivés à la lecture.

Aucun jeton, en-tête Authorization, SQL ou valeur rejetée sensible dans les erreurs.

## Déploiement et preuves

Conserver `.env` et les volumes, sauvegarder PostgreSQL avant toute mise à jour de schéma et reconstruire API et frontend depuis la branche de la PR #40 :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Aucun nouveau paramètre `.env` ni nouveau scope. Si V10 est déjà appliquée, aucune migration supplémentaire n’est requise pour cette simplification. Une base encore en V9 sera migrée par la V10 inchangée au démarrage. Après V10, une ancienne API qui utilise `language_ref` exige une restauration cohérente pour un retour à cette version ; ne pas modifier l’historique Flyway ou les checksums.

Les tests d’intégration utilisent PostgreSQL, de vrais JWT signés et un JWKS local, sans Microsoft ; le job `hearing-types-integration` couvre aussi les langues. Les tests Angular simulent HTTP ; les parcours navigateur métier utilisent les services réels. Les résultats effectivement exécutés et le commit correspondant figurent dans la PR/CI, pas dans la seule présence de fichiers. Le [guide Angular](../frontend/languages.md) décrit les essais.
