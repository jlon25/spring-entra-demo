# Prochaine tranche : auditions à organiser

## Statut et décision

Cadrage documentaire actualisé le 30 novembre 2026 après fusion du référentiel des lieux (PR #33). Les règles validées sont reprises dans le [modèle métier](audition-planning.md). Les champs et contrats proposés ci-dessous ne sont pas une API ou une migration implémentée.

La fiche autonome `heard_person` de la PR #32 est abandonnée. Les informations utiles à l’organisation sont des attributs de chaque audition ; aucune identité civile ni date de naissance n’est conservée. La PR #32 révisée ne doit apporter que de la documentation.

## Modèle retenu de l’audition

| Attribut validé | Règle |
| --- | --- |
| UID | Identifie une audition, indépendamment du système externe. Format et attribution à fixer dans le contrat technique. |
| N° personnel | Identifiant opaque de l’autre système ; peut être répété dans plusieurs auditions. Ce n’est ni une clé unique d’audition, ni un numéro de dossier. |
| Langue officielle | FR, DE ou IT ; ne change pas avec la langue d’affichage du frontend. |
| Langue de la personne | Langue nécessaire à l’organisation de cette audition ; catalogue non limité aux trois langues officielles, codification à définir. |
| Minorité | `MINOR`, `ADULT`, `UNKNOWN` ; une information inconnue ne vaut pas majeur. |
| Type d’auditoire demandé | `MALE`, `FEMALE`, `UNSPECIFIED`, selon la demande explicite, sans inférence depuis le genre de la personne. |
| Lieu | Référence à une entité administrable dédiée. |
| Type d’audition | Référence au référentiel existant de durée, pause et défenseur. |
| Version | Protection contre les modifications concurrentes. |

Les noms de propriétés JSON, types SQL, limites, nullabilité et permissions seront fixés avant chaque implémentation ; ils ne sont pas imposés par cette table conceptuelle. Recommandation : conserver le numéro personnel comme texte pour ne pas perdre ses zéros initiaux. Une même personne peut avoir des besoins différents selon ses auditions ; aucun changement ne se propage automatiquement entre celles-ci.

## Auditoire : contrainte validée

- `FEMALE` : tous les intervenants présents doivent être des femmes, y compris le défenseur et l’interprète lorsqu’ils sont présents.
- `MALE` : tous les intervenants présents doivent être des hommes.
- `UNSPECIFIED` : aucune contrainte de genre, sans suppression des autres contraintes.

La contrainte porte sur chaque rôle présent, avant les préférences de défenseur habituel, de proximité et de départage aléatoire. Une information nécessaire manquante ne permet pas de déclarer la combinaison conforme. Signaler le blocage et permettre un remplacement éligible. Le type d’auditoire n’est pas un champ décrivant le genre de la personne auditionnée.

Le backend devra contrôler la règle lors de la construction d’une proposition et de sa confirmation, ainsi qu’après remplacement ou changement de besoins. Un bouton masqué ou un contrôle Angular ne suffit pas. Les prochains rôles de présence ne devront pas contourner la contrainte par une exemption implicite.

## Minorité et futur import

La date de naissance restera dans le système source. Le futur import calculera le statut utile à l’audition avant d’enregistrer ce statut, sans persister ou journaliser la date. Aucun import n’est ajouté ici.

Avant cette étape, définir date de référence (notamment date de l’audition), règle de calcul, fréquence de mise à jour, gestion de `UNKNOWN`, identifiant externe d’audition et rapprochement des doublons. Sans nouvelle information, le statut ne se recalcule pas automatiquement. Ne pas inventer de seuil d’âge légal.

## Petites PR proposées

| Ordre | Tranche | Périmètre et critères de fin |
| --- | --- | --- |
| 1 | Référentiel des lieux | Périmètre retenu le 30 novembre 2026 : libellé uniquement, avec identifiant stable et version techniques ; création, consultation, modification et suppression avec contrôle de version. Voir le [contrat API](../api/hearing-venues.md) et le [guide frontend](../frontend/hearing-venues.md). Aucune adresse, désactivation ou réservation. |
| 2a | Contrat des auditions | [Proposition technique](../api/hearings.md) : attributs, droits, pagination, erreurs, intégrité et concurrence. Les choix de langue et de format externe restent à valider avant le code concerné. Aucun endpoint ou migration ajouté par cette PR. |
| 2b | Backend des auditions | Après stabilisation du contrat : migration additive, création/lecture/modification et tests JWT/PostgreSQL. Lieux et types référencés, type actif à la création, suppression des références bloquée et version obligatoire. |
| 2c | Interface des auditions | Liste paginée, création/édition et erreurs en FR/DE/IT ; parcours navigateur réels. Aucun créneau ou intervenant affecté automatiquement. |
| 3 | Intervenants et compétences | Rôle unique, informations nécessaires au contrôle d’auditoire, combinaisons et niveaux linguistiques définis avec le métier. Définir aussi le contexte dossier avant la préférence du défenseur. |
| 4 | Disponibilités | Intervalles, fuseaux et contraintes explicites ; pas de moteur spéculatif avant définition des règles. |
| 5 | Propositions puis confirmation | Construire des combinaisons conformes, les afficher sans réservation, revalider atomiquement au backend. Tester les confirmations concurrentes. |
| Ultérieur | Imports et exports | Formats, rapprochement, aperçu d’erreurs, calcul du statut et données minimisées ; aucune identité civile stockée. |

L’utilisateur a retenu le libellé seul pour la première version des lieux. L’identifiant technique et la version assurent la stabilité et la concurrence ; la localisation géographique reste hors périmètre. La suppression physique exige une confirmation et une version actuelle ; elle est définitive. Les futures auditions devront référencer les lieux par une clé étrangère restrictive sans cascade, afin de refuser la suppression d’un lieu référencé. La politique pour un lieu indisponible et l’éventuelle désactivation restent à définir avant cette intégration.

Le dossier reste le contexte de continuité du défenseur : le numéro personnel ne suffit pas à décider qu’un même défenseur doit suivre tous les dossiers. Aucun lien vers une table personne autonome n’est requis par ce cadrage.

## Critères d’acceptation à implémenter

- Deux auditions peuvent porter le même numéro personnel et des besoins différents sans se modifier mutuellement.
- L’interface FR/DE/IT ne transforme ni le numéro externe ni les langues métier choisies.
- `FEMALE` avec un défenseur habituel homme ne produit pas une proposition conforme ; une défenseuse éligible peut être proposée sans changement durable implicite du dossier.
- `MALE` impose la même vérification pour tous les intervenants concernés.
- Sous MALE/FEMALE, une information manquante bloque l’annonce de conformité ; elle ne constitue pas une valeur compatible par défaut.
- `UNSPECIFIED` ne filtre pas le genre mais conserve langues, rôles, disponibilité et pauses.
- Un changement de demande ou de présence impose une nouvelle vérification backend avant confirmation.
- Aucun nom, prénom ou date de naissance n’est demandé comme attribut persistant ; `UNKNOWN` n’est jamais converti silencieusement en `ADULT`.
- Les nouvelles auditions utilisent des types actifs ; désactiver un type ne modifie pas les auditions existantes automatiquement.

Ces scénarios expriment le comportement cible. Ils ne sont pas annoncés exécutés dans cette PR documentaire.

## Reprise et travail précédent

L’implémentation initiale de la PR #32 n’a pas été fusionnée sur `master`. Son retrait du diff n’efface pas les commits précédents, conservés dans l’historique de la branche.

Si cette ancienne version a été exécutée sur une VM, sa table et son historique Flyway peuvent toujours y exister : une révision de documentation ne défait pas une migration. Sauvegarder et inspecter cette base avant toute nouvelle évolution ; ne pas supprimer les données, éditer l’historique, lancer un `repair` ou réutiliser V5 avec un contenu différent pour faire passer une validation.

La PR #32 fusionnée était documentaire : elle n’a modifié ni code, ni dépendance, ni sécurité, ni configuration Docker ou base de données. La tranche des lieux décrite ci-dessous constitue l’étape d’implémentation suivante.

## Mise en œuvre du premier référentiel des lieux

La tranche des lieux ajoute une migration V5 dédiée, une API sécurisée et un écran FR/DE/IT, sans revenir à une fiche de personne autonome. L’utilisateur a confirmé le 30 novembre 2026 n’avoir jamais déployé l’ancienne V5 de la PR #32 : la base V4 est le point de départ attendu. La précaution historique ci-dessus reste applicable à toute autre base ayant exécuté cette ancienne branche.

Les auditions restent la prochaine fonctionnalité, sans moteur de planification immédiat. Les règles validées d’auditoire et de minimisation demeurent inchangées.


### Précision sur les lieux et données initiales

Les lieux de ce référentiel sont les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes seront définis séparément, ultérieurement, pour calculer les trajets. Aucun calcul de distance n’est possible avec le seul libellé actuel.

V6 complète le référentiel avec Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich, en conservant les lieux déjà présents portant exactement ces libellés. La migration V5 déjà testable reste inchangée.


## État après la PR #33 et prochaine petite PR

Le référentiel des lieux est fusionné : V5 crée la table, V6 ajoute les sept lieux initiaux et V7 accorde DELETE. Le menu **Paramètres** regroupe les types et les lieux. L’introduction historique de ce cadrage ne signifie plus que les lieux restent à implémenter.

La prochaine PR est limitée au [contrat proposé des auditions](../api/hearings.md) et à la mise à jour de l’état documentaire. Les choix techniques proposés ne sont pas des règles déjà approuvées : le catalogue des langues fait notamment l’objet d’une question à l’utilisateur. Une réponse manquante ne vaut pas acceptation. Aucune migration V8, route d’audition ou fonctionnalité Angular n’est annoncée dans cette PR.
