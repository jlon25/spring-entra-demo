# Référentiel backend des langues

## Portée

Le référentiel reprend la **nouvelle liste nettoyée fournie directement dans le message utilisateur du 1er décembre 2026**. Le classeur Excel initial n’a pas été ouvert : sa lecture était bloquée par l’environnement Cloud. Le texte du message, et non un fichier supposé lu, est la source vérifiée.

La nouvelle liste remplace celle de 113 lignes. Elle contient 87 lignes, dont une entrée Mandinka portant encore ** ; celle-ci est exclue conformément à la consigne antérieure de retirer ces lignes. Les **86 autres entrées** sont conservées, avec leurs libellés DE/FR/IT exacts. Anglais (Gambie), Anglais (Nigéria) et Français (Guinée) sont bien conservés dans cette nouvelle version.

Le [CSV initial](../data/languages-initial.csv) rend les données relisibles. SourceRow désigne le rang dans la nouvelle liste, pas les anciens IDs. Les libellés fournis ne sont pas corrigés silencieusement : certains mots et orthographes pourront être révisés explicitement par modification du référentiel.

Le référentiel comprend le backend, ses données initiales et l’écran Angular **Paramètres → Langues** pour la consultation, la création et la modification. Le futur sélecteur des auditions reste une étape séparée. Ce n’est pas un import Excel/CSV automatique.

## Identifiants et codes

- `id` : UUID interne stable. Les futures auditions devront référencer cet UUID, pas le libellé traduit.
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

Aucune suppression ni activation n’est proposée dans cette tranche. Une langue existante et ses traductions peuvent être modifiées ; une nouvelle entrée peut être créée. Le backend reste l’autorité, indépendamment de l’écran.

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

La PR #35 a livré V8 sur master. La PR #36 avait été fusionnée dans son ancienne branche, après cette livraison ; ses fichiers backend n’avaient donc pas rejoint master. La nouvelle PR cible directement master, réintègre ces fichiers et la V9 **identique** à celle déjà revue, puis ajoute l’écran Angular. Ne pas modifier V1–V9 ni relancer une migration déjà appliquée pour contourner une divergence.

V9 crée language_ref et les 86 entrées ; elle ne modifie aucune migration précédente. Le compte applicatif reçoit uniquement SELECT/INSERT/UPDATE, sans DELETE ni DDL. Les UUID/codes initiaux sont déterministes ; les créations ultérieures utilisent un nouvel UUID. Une fois appliquée, la migration n’est pas rejouée et n’annule pas les corrections manuelles des traductions au redémarrage.

Le manifeste de test reprend les 86 entrées pour vérifier accents, traductions, rangs et métadonnées contre PostgreSQL. Les tests API utilisent de vrais JWT signés et un JWKS local, sans Microsoft. Le job existant hearing-types-integration exécute aussi les tests d’API des langues ; son nom ne limite pas les classes exécutées. Les preuves et limites réellement observées sont dans la PR.

Avant essai : sauvegarder la base, conserver .env et les volumes puis reconstruire API et simulateur. Celui-ci émet les droits languages.read et languages.write ; se déconnecter puis se reconnecter. Aucun nouveau paramètre .env.

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

L’interface Angular expose **Paramètres → Langues** avec le droit languages.read. Se déconnecter puis se reconnecter après mise à jour du simulateur pour recevoir les nouveaux droits ; un ancien JWT ne les acquiert pas automatiquement. Le [guide de l’écran](../frontend/languages.md) décrit les essais. Une requête directe à l’API sans en-tête Bearer reçoit normalement 401.

Aucune fusion ni aucun déploiement ne sont effectués par l’agent.
