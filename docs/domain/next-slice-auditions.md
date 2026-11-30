# Prochaine tranche : lieux administrables puis auditions à organiser

## Statut et décision

Cadrage documentaire révisé le 29 novembre 2026 après retour utilisateur. Les règles validées sont reprises dans le [modèle métier](audition-planning.md). Les champs et contrats proposés ci-dessous ne sont pas une API ou une migration implémentée.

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
| 1 | Référentiel des lieux | Définir les champs nécessaires et les droits, puis migration additive, API et écran d’administration FR/DE/IT avec validation, concurrence et tests réels. Pas de réservation de salle ou calcul de trajet supposé. |
| 2 | Audition à organiser | Arrêter le contrat des attributs, créer/lire/modifier une audition référencée par UID ; lieux et types valides, types actifs pour une nouvelle audition, erreurs et version. Aucun créneau ou intervenant affecté automatiquement. |
| 3 | Intervenants et compétences | Rôle unique, informations nécessaires au contrôle d’auditoire, combinaisons et niveaux linguistiques définis avec le métier. Définir aussi le contexte dossier avant la préférence du défenseur. |
| 4 | Disponibilités | Intervalles, fuseaux et contraintes explicites ; pas de moteur spéculatif avant définition des règles. |
| 5 | Propositions puis confirmation | Construire des combinaisons conformes, les afficher sans réservation, revalider atomiquement au backend. Tester les confirmations concurrentes. |
| Ultérieur | Imports et exports | Formats, rapprochement, aperçu d’erreurs, calcul du statut et données minimisées ; aucune identité civile stockée. |

Pour les lieux, un libellé, une référence stable, une localisation utile et un cycle de vie sont des **propositions à détailler**, pas des champs ni un géocodage déjà validés. La politique de désactivation et de suppression d’un lieu référencé doit être définie avant son utilisation par des auditions.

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

Aucun changement de dépendance, de build, de sécurité, de configuration Docker ou de base n’est livré ici.
