# API des lieux d’audition

## Portée

Les lieux sont les **lieux d’organisation des auditions**. Les résidences des interprètes et le calcul des trajets seront traités séparément. Le profil `postgres` est requis.

Le libellé reste la seule information descriptive. Identifiant, version et changements d’état datés gèrent le cycle de vie. Aucune adresse, réservation de salle ou audition n’est créée ici.

Depuis la demande du 1er décembre 2026, la **suppression physique des lieux est interdite**, même sans dépendance. Désactivation et réactivation peuvent toutes deux être programmées à une date choisie.

## Contrat HTTP

| Route | Permission | Résultat |
| --- | --- | --- |
| GET /api/hearing-venues?active=true&onDate=YYYY-MM-DD | hearing-venues.read | 200, lieux actifs à la date choisie, triés par libellé puis UUID |
| GET /api/hearing-venues?active=false&onDate=YYYY-MM-DD | hearing-venues.read | 200, lieux inactifs à cette date |
| GET /api/hearing-venues/{id}?onDate=YYYY-MM-DD | hearing-venues.read | 200 ou 404, y compris pour un lieu inactif |
| POST /api/hearing-venues | hearing-venues.write | 201, représentation créée et Location |
| PUT /api/hearing-venues/{id} | hearing-venues.write | 200, modification du libellé avec version |
| PUT /api/hearing-venues/{id}/status | hearing-venues.write | 200, programmation ou correction d’état avec version |
| DELETE /api/hearing-venues/{id} | aucune | Interdit, même avec le droit d’écriture |

`active` vaut true par défaut. `onDate` est facultatif : le défaut est le jour courant en **Europe/Zurich**. La consultation peut porter sur une date passée ou future. Les dates sont des jours calendaires ISO YYYY-MM-DD, sans heure ; un changement s’applique dès le début du jour indiqué dans ce fuseau.

Création : `{"label":"Lieu fictif A"}`. Modification du libellé : `{"label":"Lieu fictif B","version":0}`.

La représentation conserve `id`, `label`, `version` et ajoute `active` à la date consultée et `statusChanges`, la chronologie des changements datés :

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "label": "Lieu fictif A",
  "version": 2,
  "active": true,
  "statusChanges": [
    {"effectiveDate": "2027-01-10", "active": false},
    {"effectiveDate": "2027-01-20", "active": true}
  ]
}
```

Cet exemple illustre une consultation avant le 10 janvier 2027. Le lieu sera inactif du 10 au 19 inclus et actif à partir du 20. Avant son premier changement, il est actif. L’état correspond au dernier changement dont la date est inférieure ou égale à la date consultée ; aucun cron ou redémarrage n’est nécessaire pour le faire évoluer.

## Programmer ou corriger un changement

```json
{"active":false,"effectiveDate":"2027-01-10","version":0}
```

Les trois propriétés sont obligatoires. Une date d’effet passée par rapport au jour courant suisse est refusée pour préserver les périodes déjà écoulées. Aujourd’hui et les dates futures sont acceptés.

Il existe au plus un changement par lieu et par date. Une nouvelle écriture à la **même date** remplace l’état prévu à cette date et incrémente la version du lieu ; toutes les autres dates restent enregistrées. La confirmation présente cette conséquence.

Pour neutraliser une désactivation future, enregistrer à sa date un état actif, après vérification de toute la chronologie. Pour déplacer un changement, neutraliser l’ancienne date puis programmer la nouvelle : programmer seulement une nouvelle date ne supprime pas l’ancienne. Les écritures ne garantissent pas qu’aucun autre changement ultérieur n’existe ; le consulter dans la liste.

Les transitions répétant un état sont permises et ne créent pas de nouvelle dépendance métier. Une réactivation à une date donnée ne supprime pas une désactivation déjà prévue plus tard.

## Validation, droits et concurrence

Le libellé est obligatoire, normalisé par String.strip et limité à 120 unités UTF-16. Les libellés ne sont pas uniques ; l’UUID distingue les lieux. Changer la langue d’interface ne traduit pas le libellé métier.

Champs inconnus, types invalides, UUID/date invalides, version absente/négative, date d’effet passée : 400 application/problem+json. Absence du lieu : 404. Version périmée : 409, avec rechargement explicite puis nouvelle confirmation. Aucune valeur rejetée, SQL, jeton ou trace interne dans les erreurs.

JWT absent/invalide : 401 ; droit insuffisant : 403. Les droits types et api.read ne donnent pas accès aux lieux. Le droit d’écriture n’implique pas la lecture. DELETE est refusé par Spring Security même pour un compte disposant de hearing-venues.write.

La version du lieu protège le libellé et sa programmation. La comparaison de version, son incrément et l’écriture de la transition forment une transaction unique ; deux écritures concurrentes d’une même version ne réussissent pas toutes les deux. Modifier le libellé conserve les changements d’état.

## Stockage, migration et reprise

V1 à V7 restent inchangées. **V8** crée une table des changements datés, conserve toutes les lignes de lieux et **révoque DELETE sur hearing_venue** pour le compte applicatif. Les changements sont liés au lieu par une référence restrictive et une clé composée du lieu et de la date. L’application peut les consulter, insérer et modifier, sans droit de suppression de lieux ni de DDL.

Les lieux existants sans changement sont actifs : V8 ne déduit aucune fermeture. V6 a créé Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich ; elle n’est pas rejouée. Les lieux supprimés avec une ancienne version ne sont pas restaurés automatiquement. Récupérer des données supprimées exige une restauration ou une recréation explicite ; ne pas réexécuter V6, modifier des checksums ni forcer repair.

Sauvegarder avant mise à jour, conserver .env et les volumes, reconstruire API et frontend. Aucun nouveau paramètre .env ni scope. Le simulateur peut garder les droits existants. Les tests PostgreSQL utilisent une base jetable : ne jamais pointer TEST_DB_URL sur la base de la VM.

L’ancienne V5 heard_person abandonnée n’a pas été déployée par l’utilisateur. Toute autre base l’ayant appliquée demande un diagnostic spécifique avant migration, sans suppression de volume.

## Conséquences pour les futures auditions

Désactiver conserve l’identifiant, les données, les références et les périodes enregistrées. Cela ne déplace, n’annule ni ne supprime automatiquement aucune audition.

Il n’existe pas encore de réservation d’audition dans cette version. Les futurs contrôles devront évaluer le lieu à la **date de l’audition**, pas seulement aujourd’hui, et revérifier au backend lors de la confirmation. La politique de signalement et de traitement des auditions déjà planifiées dans une période devenue inactive devra être définie avant cette intégration. Une désactivation seule ne prouve pas qu’une audition future a été traitée.

Sources déterminantes PostgreSQL 18 : [dates](https://www.postgresql.org/docs/18/datatype-datetime.html) et [privilèges](https://www.postgresql.org/docs/18/ddl-priv.html). Les résultats réellement exécutés sont rapportés dans la PR et la CI.
