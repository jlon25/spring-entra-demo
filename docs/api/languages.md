# Référentiel partagé des langues et variantes

## Portée

Le référentiel reprend la **nouvelle liste nettoyée fournie directement dans le message utilisateur du 1er décembre 2026**. Le classeur Excel initial n’a pas été ouvert : sa lecture était bloquée par l’environnement Cloud. Le texte du message, et non un fichier supposé lu, est la source vérifiée.

La nouvelle liste remplace celle de 113 lignes. Elle contient 87 lignes, dont une entrée Mandinka portant encore ** ; celle-ci est exclue conformément à la consigne antérieure de retirer ces lignes. Les **86 autres entrées** sont conservées, avec leurs libellés DE/FR/IT exacts. Anglais (Gambie), Anglais (Nigéria) et Français (Guinée) sont bien conservés dans cette nouvelle version.

Le [CSV initial](../data/languages-initial.csv) rend les données relisibles. SourceRow désigne le rang dans la nouvelle liste, pas les anciens IDs. Les libellés fournis ne sont pas corrigés silencieusement : certains mots et orthographes pourront être révisés explicitement par modification du référentiel.

Le référentiel comprend le backend, ses données initiales et l’écran Angular **Paramètres → Langues**. V10 sépare langues de base, régions et variantes, en conservant les identifiants existants. La PR frontend dépendante ajoute les onglets variantes, langues de base et régions, les associations et les filtres d’activation. Le futur sélecteur des auditions reste une étape séparée. Ce n’est pas un import Excel/CSV automatique.

## Identifiants et codes

- `id` : UUID interne stable de la **variante linguistique**. Les futures auditions et compétences d’interprètes devront référencer cet UUID, pas le libellé traduit ni deux identifiants indépendants.
- `code` : identifiant applicatif unique et immuable, L001 à L087 pour les données initiales, sans L044 (ligne exclue). Ce sont des codes **locaux**, pas des codes ISO.
- `languageTag` : indicatif primaire de langue facultatif, issu du registre IANA pour les rapprochements retenus. Il comporte ici deux ou trois lettres minuscules et peut être partagé par plusieurs entrées.
- `source_id` : rang de provenance conservé en base pour les données initiales ; non modifiable par l’API. Une création via API ne reçoit pas de rang source.
- `labels` : trois libellés DE/FR/IT indépendants.
- `version` : contrôle des écritures concurrentes.

Un code standard n’est pas une clé unique du référentiel. Par exemple, plusieurs entrées d’arabe ont l’indicatif ar tout en conservant des identifiants et régions distincts. Les codes génériques/macrolangues retenus ne prouvent pas une variété régionale précise.

L’API vérifie la **syntaxe** de languageTag ; elle ne contacte pas IANA et ne garantit pas qu’une valeur modifiée manuellement soit enregistrée ou corresponde linguistiquement au libellé. Ce champ est une métadonnée, pas une règle d’éligibilité. Aucun rapprochement ne prouve qu’un interprète maîtrise une variété, une direction d’interprétation ou un niveau de compétence.

### Rapprochements incertains laissés vides

| Code local | Entrée |
| --- | --- |
| L013 | Badini (Irak) |
| L037 | Kriol (Guinée-Bissau) |
| L038 | Kurmanci (Syrie) |
| L039 | Kurmanci (Turquie) |
| L041 | Malinké (Guinée) |
| L055 | Punjabi (Pakistan) |
| L064 | Sorani (Irak) |
| L065 | Sorani (Iran) |

Les autres 78 entrées ont un indicatif renseigné. Les valeurs vides ne bloquent pas leur utilisation : les codes locaux et UUID existent. On ne déduit pas une variété depuis le seul pays et on ne fusionne aucune entrée sur la base d’un indicatif commun.

Source déterminante : [registre officiel IANA des sous-tags linguistiques](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry), version consultée du 18 novembre 2026. Les sous-tags BCP 47 ne doivent pas être présentés indistinctement comme des codes ISO 639 à trois lettres. Les pages SIL ISO 639-3 inaccessibles n’ont pas servi de preuve de consultation.

## Contrat HTTP

Profil postgres requis.

| Route | Droit | Réponse |
| --- | --- | --- |
| GET /api/languages | languages.read | 200, liste triée par code puis UUID |
| GET /api/languages/{id} | languages.read | 200 ou 404 |
| POST /api/languages | languages.write | 201, représentation et Location |
| PUT /api/languages/{id} | languages.write | 200, 404 si absent, 409 si version périmée |

Aucune suppression physique n’est proposée. Les variantes, langues de base et régions peuvent être créées et modifiées. Les variantes et langues de base peuvent être activées/désactivées immédiatement, avec version. Le backend reste l’autorité, indépendamment de l’écran. Le détail du contrat normalisé figure ci-dessous.

Exemple fictif de création :

```json
{
  "code": "TEST_LANG",
  "languageTag": null,
  "labels": {
    "de": "Fiktive Sprache",
    "fr": "Langue fictive",
    "it": "Lingua fittizia"
  }
}
```

Modification : envoyer languageTag, les trois labels et la version réellement lue, sans code ni id. Le code est immuable ; les libellés et la métadonnée de langue restent ajustables. Changer les traductions n’altère ni UUID ni provenance. Les réponses contiennent id, code, languageTag, labels et version.

Code obligatoire : 1 à 32 caractères, premier caractère A–Z, puis A–Z, chiffres, tiret ou underscore. Aucun changement de casse implicite. Les trois libellés sont obligatoires, non blancs, normalisés par String.strip et limités à 160 unités UTF-16. languageTag peut être null ou absent ; lorsqu’il est renseigné, il comporte deux ou trois lettres minuscules.

Champs inconnus (y compris dans labels), types JSON invalides, libellé manquant, code mal formé, UUID invalide ou version absente/négative : 400 application/problem+json. Code déjà utilisé : 409. Version périmée : 409 ; le client doit recharger et demander une nouvelle confirmation plutôt que réessayer silencieusement.

JWT absent ou invalide : 401 ; droit insuffisant : 403. Les droits sont indépendants : languages.write n’implique pas languages.read, api.read et les droits types/lieux n’accordent pas l’accès. DELETE reste refusé. Aucun jeton, en-tête Authorization, valeur rejetée ou SQL dans les erreurs.

## Migrations, tests et déploiement

La PR #37 a réintégré le backend des langues et V9 sur master, avec l’écran Angular. Cette évolution ajoute V10 après cette base ; V9 reste identique. Ne pas modifier une migration déjà appliquée ni la relancer pour contourner une divergence.

V9 crée historiquement language_ref et les 86 entrées ; V10 renomme cette table en language_variant et lui associe langues de base et régions. V1–V9 restent inchangées. Le compte applicatif reçoit uniquement SELECT/INSERT/UPDATE, sans DELETE ni DDL. Les UUID/codes initiaux sont déterministes ; les créations ultérieures utilisent un nouvel UUID. Une fois appliquée, la migration n’est pas rejouée et n’annule pas les corrections manuelles des traductions au redémarrage.

Le manifeste de test reprend les 86 entrées pour vérifier accents, traductions, rangs et métadonnées contre PostgreSQL. Les tests API utilisent de vrais JWT signés et un JWKS local, sans Microsoft. Le job existant hearing-types-integration exécute aussi les tests d’API des langues ; son nom ne limite pas les classes exécutées. Les preuves et limites réellement observées sont dans la PR.

Avant essai : sauvegarder la base, conserver .env et les volumes puis reconstruire API et simulateur. Celui-ci émet les droits languages.read et languages.write ; se déconnecter puis se reconnecter. Aucun nouveau paramètre .env.

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

L’interface Angular expose **Paramètres → Langues** avec le droit languages.read. Se déconnecter puis se reconnecter après mise à jour du simulateur pour recevoir les nouveaux droits ; un ancien JWT ne les acquiert pas automatiquement. Le [guide de l’écran](../frontend/languages.md) décrit les essais. Une requête directe à l’API sans en-tête Bearer reçoit normalement 401.

Aucune fusion ni aucun déploiement ne sont effectués par l’agent.


## Modèle normalisé et compatibilité

Trois tables du schéma `auditions` partagent le référentiel : `language_base`, `geographic_region` et `language_variant`. Le schéma est un espace de noms technique ; ces données pourront aussi être utilisées par les compétences des interprètes. La [décision de modèle](../domain/language-variants.md) précise pourquoi la région est facultative et pourquoi le couple langue–région n’est pas unique.

V10 renomme la table existante sans recopier un second référentiel concurrent. Les variantes conservent UUID, code, traductions, indicatif, provenance et version, y compris les entrées personnalisées. Le mapping des données initiales utilise la provenance, jamais une traduction ou un indicatif modifiable. Une entrée personnalisée reçoit une langue de base propre sans région inventée.

L’activation effective d’une variante est `active && langueDeBase.active`. Réactiver le parent ne réactive pas une variante désactivée individuellement. Les régions n’ont pas d’état actif dans cette tranche. Les anciennes références restent consultables et aucune suppression physique n’est disponible.

`/api/languages` reste la ressource des variantes. Ses anciens champs et appels sont conservés pour l’écran existant ; les nouvelles propriétés décrivent l’association et son état. La liste complète reste la réponse par défaut afin de préserver ce client ; `GET /api/languages?active=true` filtre les variantes effectivement actives et `?active=false` les variantes effectivement inactives (y compris celles dont le parent est inactif).

Les nouvelles ressources `/api/language-bases` et `/api/geographic-regions` utilisent les mêmes droits `languages.read` pour GET et `languages.write` pour POST/PUT. Les codes sont locaux et immuables ; les libellés restent traduits DE/FR/IT. Les changements d’état des bases et variantes exigent eux aussi un droit d’écriture et la version lue. Aucun scope supplémentaire ni changement de mot de passe n’est nécessaire.

### Déploiement et retour arrière

Sauvegarder PostgreSQL avant mise à jour. Reconstruire l’API avec la configuration Compose existante ; Flyway applique V10 au démarrage. Garder `.env` et les volumes. L’interface de la PR frontend dépendante exige ce backend. La liste des variantes et les langues de base y affichent les actifs par défaut ; l’API /api/languages continue toutefois de retourner la liste complète en l’absence de filtre.

Après V10, une ancienne API qui requête `language_ref` n’est plus compatible avec la base. Un retour à cette version exige une restauration cohérente de la sauvegarde et de l’application, avec prise en compte des écritures réalisées depuis celle-ci. Ne pas effacer les volumes, changer les checksums, lancer un `repair` ou modifier l’historique pour simuler un retour arrière.


### Champs et routes de la normalisation

Une réponse variante ajoute `languageId` (UUID de la langue de base), `regionId` (UUID ou null), `active` (état propre) et `effectiveActive` (état effectif calculé). Les anciens champs `id`, `code`, `languageTag`, `labels` et `version` restent présents.

| Route | Corps ou comportement |
| --- | --- |
| POST /api/languages | Ancien corps ci-dessus, plus `languageId` et `regionId` facultatifs ; sans langue de base, création transactionnelle d’une base propre. Un parent inactif est refusé avec 409. |
| PUT /api/languages/{id} | Ancien contrat inchangé : `languageTag`, `labels`, `version` ; conserve association et activation. |
| PUT /api/languages/{id}/association | `languageId` obligatoire, `regionId` facultatif ou null, `version`. Une région absente ou null retire la région ; ne pas utiliser cette route pour changer les traductions. |
| PUT /api/languages/{id}/status | `active` booléen et `version`. La réactivation propre ne force pas celle du parent ; consulter `effectiveActive`. |
| GET /api/language-bases et GET /api/language-bases/{id} | Langues de base : `id`, `code`, `labels`, `active`, `version`. |
| POST /api/language-bases | `code` et `labels` DE/FR/IT. |
| PUT /api/language-bases/{id} | `labels` et `version`. |
| PUT /api/language-bases/{id}/status | `active` et `version`. |
| GET /api/geographic-regions et GET /api/geographic-regions/{id} | Régions : `id`, `code`, `labels`, `version`. |
| POST /api/geographic-regions | `code` et `labels` DE/FR/IT. |
| PUT /api/geographic-regions/{id} | `labels` et `version`. |

Les codes de bases et régions autorisent 1 à 64 caractères selon la même syntaxe que les codes de variantes ; la limite historique des variantes reste 32. Les langues de base créées pour compatibilité utilisent un code local déterministe commençant par C suivi d’un UUID sans tirets ; il ne s’agit pas d’un code ISO. Les trois traductions restent obligatoires, non blanches et limitées à 160 unités UTF-16.

Les écritures sont atomiques et versionnées ; une version périmée reçoit 409. Une association vers un identifiant inexistant est refusée et ne doit créer aucune donnée partielle. Réutiliser une paire langue–région existante est autorisé : plusieurs variantes peuvent décrire cette même paire avec leurs libellés propres. Ni une modification du parent ni son changement d’état ne réécrivent la version propre des variantes ; `effectiveActive` est recalculé à la lecture.
