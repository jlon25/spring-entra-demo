# Planification des auditions — cadrage métier révisé

## Statut et portée

Ce document formalise les règles retenues, révisées autour de l’audition. État vérifié le 30 novembre 2026 sur `master` après fusion de la PR #33 : Java 21/Spring Boot 4.0.9, PostgreSQL, migrations V1 à V7, interface Angular FR/DE/IT, types et lieux d’organisation des auditions sont présents. Les lieux sont accessibles dans Paramètres, avec création, modification et suppression versionnée. Les auditions, dossiers, intervenants, disponibilités et imports restent à implémenter. Le [contrat proposé des auditions](../api/hearings.md) prépare la prochaine tranche ; il ne constitue pas une API ou une migration déjà livrée.

Les règles **retenues** ci-dessous proviennent des besoins exprimés. Les **recommandations** proposent une façon de les rendre vérifiables. Les **points ouverts** doivent être tranchés avant l’implémentation concernée. PostgreSQL est déjà utilisé ; les schémas et contrats des prochaines fonctionnalités restent à définir dans leurs tranches respectives.

## Objet central et vocabulaire

Les lieux administrables désignent les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes constituent une information distincte, à définir et implémenter plus tard pour le calcul des trajets. Le référentiel initial des lieux d’audition est limité au libellé ; il ne permet pas encore de calculer une distance.

L’audition est le besoin à organiser. Pour un lieu d’audition renseigné, sa planification recherche un créneau et une affectation des intervenants compatibles avec ses besoins ; ce lieu sert notamment à comparer la proximité des interprètes.

| Objet conceptuel | Responsabilité et liens |
| --- | --- |
| Personne auditionnée (notion métier) | Pas d’entité ou fiche autonome `heard_person`. Le numéro personnel, qui identifie un dossier dans le système externe, et les informations strictement nécessaires sont portés par chaque audition, sans identité civile ni date de naissance. |
| Dossier | Contexte de regroupement des auditions et du défenseur habituel éventuel. La continuité est limitée au dossier externe identifié par le numéro personnel. Ce numéro est alphanumérique, de 10 caractères maximum. La représentation interne de ce regroupement et du défenseur habituel reste à définir, sans dépendance à une entité personne autonome. |
| Audition | Objet central portant UID, numéro personnel externe, langue officielle FR/DE/IT, langue de la personne, statut de minorité, demande d’auditoire, référence de lieu, référence de type et version. Le contexte dossier, les champs de recherche et les affectations seront précisés ensuite. |
| Type d’audition | Configuration administrable : durée, pause minimale propre au type et règle de défenseur à deux valeurs « requis / non requis ». Le catalogue initial et les valeurs chiffrées restent à définir. |
| Besoin particulier | Contrainte explicite de l’audition. La demande d’auditoire est validée pour tous les intervenants présents ; les dispositions supplémentaires liées à la minorité restent à préciser sans règle juridique inventée. |
| Intervenant | Personne affectable avec un rôle unique à ce stade : défenseur juridique externe, chargé d’audition, procès-verbaliste ou interprète. |
| Compétence d’interprétation | Langue et niveau de maîtrise par interprète, complétés par les combinaisons de traduction qu’il peut assurer vers la langue de base. Parler deux langues ne prouve pas à lui seul la compétence de traduction. |
| Disponibilité | Intervalle fourni par un intervenant ; à confronter aux auditions déjà confirmées et à la pause minimale. La collecte et le fuseau des disponibilités restent à préciser. |
| Lieu | Entité administrable référencée par l’audition. Sa localisation permettra la comparaison géographique des interprètes ; aucune réservation de salle ou règle de capacité n’est présumée. |
| Paramètres de planification | Durées et pauses minimales par type, administrables ; la pause configurée, éventuellement nulle, s’applique à chaque intervenant. |
| Proposition | Créneau et affectations possibles, avec critères appliqués, avertissements et alternatives. Elle ne réserve rien. |
| Audition confirmée et affectations | Résultat de la validation finale du backend, avec un intervenant pour chaque rôle requis et les paramètres utilisés. |

Les comptes de connexion, permissions applicatives et rôles métier sont des notions distinctes : être « interprète » dans le métier ne donne pas automatiquement le droit de consulter ou modifier des dossiers.

## Attributs de l’audition et minimisation validés

Les données utiles à l’organisation sont portées par l’audition, et non par une fiche autonome de personne. Les noms techniques ci-dessous servent au cadrage : ils ne constituent pas encore un contrat JSON ou SQL livré.

| Attribut retenu | Sens et limites |
| --- | --- |
| UID | Identifiant unique de l’audition, distinct du numéro personnel externe. Son format et sa génération seront fixés dans le contrat d’API. |
| N° personnel | Numéro de dossier dans un autre système, alphanumérique et limité à 10 caractères. Plusieurs auditions d’un même dossier portent ce numéro ; il n’est pas unique parmi les auditions. Le conserver comme texte, avec ses zéros initiaux. La casse et la définition technique des caractères alphanumériques restent à préciser, sans convertir arbitrairement la valeur. |
| Langue officielle de l’audition | FR, DE ou IT ; indépendante de la langue de l’interface. |
| Langue de la personne auditionnée | Choix dans un référentiel préexistant fourni par le backend, ajustable et doté de libellés français, allemands et italiens. La liste initiale sera fournie par l’utilisateur ; identifiants/codes restent à fixer. Les langues proposées ne sont pas limitées à FR/DE/IT. Une langue déclarée ne suffit pas à prouver la maîtrise ou à dispenser d’interprète. |
| Statut de minorité | `MINOR`, `ADULT`, `UNKNOWN`, applicable à cette audition. `UNKNOWN` n’est jamais assimilé à `ADULT`. |
| Type d’auditoire demandé | `MALE`, `FEMALE`, `UNSPECIFIED` ; demande explicite de la personne, jamais déduite de son genre. Voir C11. |
| Lieu de l’audition | Référence à une entité administrable dédiée, plutôt qu’une adresse libre répétée dans chaque audition. |
| Type d’audition | Référence au référentiel existant de durée, pause et besoin de défenseur ; seuls les types actifs seront proposés pour de nouvelles auditions. |
| Version | Contrôle des modifications concurrentes de l’audition. Les changements de besoins devront aussi être revalidés par la confirmation backend. |

Aucun nom, prénom, date de naissance ou dossier d’identité n’est prévu dans cette représentation. Une référence permettant un rapprochement externe n’est pas une garantie d’anonymisation irréversible ; elle ne doit pas incorporer les données exclues.

Un même dossier externe peut nécessiter plusieurs auditions, par exemple une première audition puis une audition complémentaire. Chacune possède son propre UID et ses attributs : modifier le type, la langue officielle ou le lieu de la seconde ne change pas automatiquement ceux de la première. Cela ne supprime pas le contexte commun du dossier ni la préférence future pour son défenseur habituel. Toute mise à jour commune ou import ultérieur devra définir explicitement les auditions concernées ; aucune propagation implicite depuis une fiche personne inexistante.

Le futur import calculera le statut de minorité depuis la date de naissance source puis n’enregistrera que le statut nécessaire. Ni la date source ni sa valeur dans les logs ou messages d’erreur ne doivent être conservées. L’import n’est pas encore livré : date de référence du calcul (notamment au regard de la date d’audition), règle de calcul, rapprochement et fréquence d’actualisation restent à définir. Sans nouvelle information importée, le statut ne se recalcule pas automatiquement ; aucun seuil d’âge n’est inventé.

## Règles retenues

### Contraintes à satisfaire

| Référence | Règle | Vérification attendue |
| --- | --- | --- |
| C1 | Un intervenant possède un seul rôle à ce stade. | Aucun cumul de rôles par la même personne dans le référentiel de cette version. |
| C2 | Les rôles requis dépendent de l’audition. Le chargé d’audition et le procès-verbaliste doivent être affectés ; le recours au défenseur dépend du type. | Tous les rôles requis sont pourvus par des intervenants éligibles avant confirmation. La configuration du type doit expliciter la règle de défenseur. |
| C3 | Un interprète peut être omis si la personne peut participer dans la langue de base DE, FR ou IT. | Le besoin d’interprète est déterminé explicitement ; une simple langue déclarée ne dispense pas d’une décision métier sur sa maîtrise. |
| C4 | Si un interprète est requis, sa combinaison linguistique doit couvrir la langue de la personne et la langue de base de l’audition. | Combinaison compatible et, lorsqu’un seuil est défini pour le besoin, niveaux par langue suffisants. Aucun seuil ou équivalence ne doit être inventé. |
| C5 | Les besoins particuliers applicables doivent être respectés. | Besoin explicite et portée identifiée ; si une disposition indispensable n’est pas définie, signaler l’information manquante au lieu d’annoncer une proposition conforme. |
| C6 | Chaque intervenant doit être disponible pendant l’audition, sans chevauchement avec une audition confirmée. | Contrôle des disponibilités et affectations actuelles pour chacun. |
| C7 | Une pause minimale configurable, positive ou nulle, sépare deux auditions pour chaque intervenant. | Pour deux auditions successives d’un même intervenant, début suivant ≥ fin précédente + pause applicable ; vérifier les deux côtés du créneau proposé. |
| C8 | La durée dépend du type et les durées/pauses sont configurables dans l’administration. | Durée strictement positive et pause minimale positive ou nulle ; aucun changement administratif ne déplace silencieusement une audition planifiée. |
| C9 | Une proposition n’effectue aucune réservation provisoire. | Plusieurs propositions peuvent concerner les mêmes ressources ; leur affichage ne garantit pas leur disponibilité future. |
| C10 | La confirmation est décidée par le backend sur les données actuelles. | Vérifications et enregistrement empêchent atomiquement deux confirmations incompatibles ; le contrôle Angular seul ne suffit jamais. |
| C11 | La demande d’auditoire s’applique à tous les intervenants présents, défenseur et interprète compris. `FEMALE` exige des femmes ; `MALE` exige des hommes ; `UNSPECIFIED` n’impose aucune contrainte de genre. | Filtrer chaque rôle présent avant toute proposition, puis revérifier côté backend à la confirmation. Avec une exigence MALE/FEMALE, une information manquante ne permet pas d’annoncer la conformité. Signaler le blocage et rechercher un remplacement. |

Le type d’auditoire exprime l’environnement demandé ; il n’est pas le genre de la personne auditionnée. La contrainte C11 concerne les intervenants présents (chargé d’audition, procès-verbaliste, interprète et défenseur lorsqu’ils sont présents). Un éventuel nouveau rôle d’accompagnant devra être intégré explicitement à la liste des présences et au contrôle, sans exemption implicite. La façon de renseigner l’information des intervenants reste à concevoir ; elle ne peut pas être supposée connue.

La demande d’auditoire prime sur la continuité du défenseur, la proximité et le hasard. Un défenseur habituel incompatible est signalé ; un remplacement éligible reste possible. Les dispositions liées à la minorité ne sont pas déduites automatiquement ; aucune règle juridique n’est inventée.

### Préférences et départage

| Référence | Préférence | Conséquence |
| --- | --- | --- |
| P1 | Proposer en priorité le défenseur habituel du dossier lorsqu’un défenseur est requis et qu’il est éligible/disponible. | Cette continuité n’est jamais un blocage absolu. Son indisponibilité ou son incompatibilité avec la demande d’auditoire est signalée et un autre défenseur éligible peut être sélectionné. |
| P2 | Un remplacement du défenseur est ponctuel par défaut. | Il ne modifie pas le défenseur habituel du dossier. Une action explicite permet de changer aussi cette référence durable. Le premier rattachement durable doit être explicite. |
| P3 | Favoriser les interprètes les plus proches du lieu de l’audition parmi ceux qui satisfont les contraintes. | Réduire potentiellement temps d’engagement, transport et nuitées. La proximité ne permet pas d’écarter une exigence linguistique ou la pause configurée. |
| P4 | Utiliser le tirage aléatoire entre candidats ou combinaisons admissibles de même priorité. | Chercher une affectation complète réalisable avant le départage ; ne pas choisir isolément une personne qui rendrait les autres rôles impossibles. Le hasard ne constitue pas une garantie d’équité de charge. |

La méthode exacte de proximité, les niveaux de priorité et l’ordre de comparaison entre deux propositions ayant des créneaux différents restent à définir. Le coût réel n’est pas assimilé à une distance : tarifs, durée de trajet et nécessité de nuitée ne sont pas encore modélisés. Si un déplacement rend un créneau irréalisable, il devra devenir une contrainte explicite une fois ses règles définies.

## Recherche, proposition et confirmation

1. Renseigner les attributs de l’audition (numéro personnel externe, langues, minorité, demande d’auditoire, type et lieu) et le contexte dossier lorsqu’il sera défini. Vérifier les informations manquantes avant de lancer la recherche.
2. Déterminer tous les rôles présents et filtrer les intervenants éligibles : demande d’auditoire pour chacun, combinaisons linguistiques et niveaux requis lorsqu’ils sont définis.
3. Rechercher des créneaux et des combinaisons complètes respectant disponibilités, durées et pauses de tous les intervenants.
4. Appliquer les préférences de continuité du défenseur et de proximité des interprètes, puis départager aléatoirement à priorité égale selon une politique à préciser.
5. Afficher une proposition expliquée : créneau, lieu, rôles, personnes, critères retenus, éventuelle indisponibilité du défenseur habituel et alternatives. Signaler clairement « non réservé ».
6. Permettre la sélection d’une autre personne éligible et la distinction entre remplacement ponctuel du défenseur et changement durable pour le dossier. Toute modification exige une nouvelle vérification de la combinaison.
7. À la confirmation depuis Angular, le backend relit les disponibilités, affectations et besoins applicables puis valide la durée, les pauses, la demande d’auditoire pour chaque présence et l’éligibilité. Vérification et écriture forment une opération empêchant les doubles réservations concurrentes.
8. Si une contrainte n’est plus satisfaite, refuser la confirmation avec une explication exploitable : ressource devenue occupée, pause insuffisante, compétence incompatible ou besoin incomplet. Permettre une nouvelle proposition ; ne pas remplacer silencieusement un intervenant pour confirmer.

**Recommandation de traçabilité** : conserver les valeurs de durée/pause et critères qui ont servi à construire la proposition et à confirmer l’audition. Conserver les affectations réellement choisies et la portée ponctuelle/durable d’un remplacement. Modifier les paramètres admin ne replanifie pas les auditions confirmées. La politique de réévaluation des propositions anciennes et des auditions confirmées après modification d’une règle reste ouverte ; tout écart doit être explicite avant confirmation.

Le mécanisme transactionnel ou de verrouillage, les codes HTTP et la représentation d’un conflit restent à concevoir avec le backend et les tests. Ce document ne fige pas une technologie de stockage ou un contrat d’API.

## Exemples d’acceptation pour l’implémentation future

Ces scénarios sont des critères à implémenter, pas des tests déjà exécutés.

- **Auditoire féminin demandé** : avec `FEMALE`, tous les intervenants de la proposition sont des femmes, y compris interprète et défenseur s’ils sont présents. Un défenseur habituel homme est incompatible même s’il est disponible ; proposer une remplaçante éligible sans changer silencieusement le défenseur habituel du dossier.
- **Information manquante** : avec `FEMALE` ou `MALE`, un intervenant dont l’information requise manque ne peut pas être annoncé conforme. Expliquer le blocage ; le tirage aléatoire ne contourne pas ce refus.
- **Auditoire masculin demandé** : avec `MALE`, appliquer la même vérification à chaque intervenant ; aucune exemption liée au rôle.
- **Sans exigence de genre** : avec `UNSPECIFIED`, ne pas filtrer sur le genre ; les langues, disponibilités, pauses et autres contraintes continuent de s’appliquer.
- **Revalidation des présences** : si la demande change ou qu’un intervenant est remplacé après une proposition, revérifier toutes les présences à la confirmation backend ; ne pas confirmer une ancienne combinaison devenue incompatible.
- **Données par audition** : deux auditions du même dossier externe peuvent avoir des types, langues officielles ou lieux différents ; modifier les attributs de l’une ne réécrit pas automatiquement ceux de l’autre, sans supprimer leur rattachement commun au dossier. Aucun nom ni date de naissance n’est ajouté.
- **Continuité préférée** : étant donné un dossier ayant un défenseur habituel disponible et éligible, quand une audition nécessitant ce rôle est proposée, alors ce défenseur est priorisé.
- **Remplacement possible** : étant donné ce défenseur indisponible et un autre défenseur éligible disponible, quand l’organisateur recherche une audition, alors l’indisponibilité est visible et le remplacement est possible ; confirmer ce remplacement ponctuel ne change pas le défenseur habituel.
- **Changement durable explicite** : étant donné un remplacement choisi, quand l’organisateur demande explicitement le changement du défenseur habituel, alors la nouvelle référence concerne ce dossier uniquement, sans réaffectation silencieuse de ses autres auditions.
- **Interprète non nécessaire** : étant donné que la participation dans la langue de base est explicitement possible, quand les rôles sont déterminés, alors l’absence d’interprète n’empêche pas une proposition conforme.
- **Compétence avant proximité** : étant donné un besoin de niveau minimal défini et deux interprètes proches/éloignés, quand seul le plus éloigné satisfait le niveau et la combinaison linguistique, alors le plus proche n’est pas admissible.
- **Proximité avant hasard** : étant donné deux interprètes éligibles dans des priorités géographiques différentes, quand une combinaison réalisable existe avec le plus proche, alors le hasard ne doit pas supprimer la préférence géographique. À priorité égale, plusieurs choix restent possibles.
- **Pause obligatoire** : étant donné une audition précédente finissant à 10 h et une pause de 15 minutes applicable à un intervenant, quand une autre audition est recherchée, alors 10 h 10 est refusé et 10 h 15 peut être retenu si toutes les autres contraintes sont satisfaites. Appliquer aussi le contrôle à l’audition suivante.
- **Aucune réservation à l’affichage** : étant donné une proposition affichée, quand elle n’est pas confirmée, alors elle ne bloque pas le créneau pour un autre utilisateur.
- **Confirmation concurrente** : étant donné deux propositions incompatibles partageant un intervenant, quand deux utilisateurs les confirment simultanément, alors une seule confirmation peut être enregistrée ; l’autre reçoit un conflit expliqué et peut rechercher une alternative.
- **Besoin incomplet** : étant donné une audition de mineur dont les dispositions nécessaires ne sont pas encore définies, quand une conformité complète ne peut pas être établie, alors l’application signale le besoin de complément au lieu d’inventer les dispositions.
- **Paramètres modifiés** : étant donné une proposition calculée avec une ancienne durée ou pause, quand l’administration les modifie, alors aucune audition ne se déplace automatiquement et la confirmation suit la politique explicite retenue, avec les écarts présentés à l’utilisateur.

## Parcours Angular cible

Les écrans envisagés, à détailler dans une tâche frontend, sont : auditions et contexte dossier ; lieux administrables ; types et paramètres admin ; intervenants, langues et compétences ; saisie des disponibilités ; recherche et comparaison des propositions ; sélection/remplacement ; confirmation ou affichage d’un conflit ; planning confirmé.

Le frontend doit expliquer les refus et distinguer proposition de confirmation. Il ne calcule pas seul l’éligibilité ni la disponibilité faisant autorité. Les protections de navigation ou boutons masqués ne remplacent pas les autorisations backend. L’échelle des compétences, le calendrier visuel, les droits admin et les technologies de composants ne sont pas arrêtés ici.

## Imports et exports ultérieurs

Le besoin exprimé comprend les échanges avec Outlook, CSV et Excel, ainsi que l’export des résultats vers une application externe. Le transfert régulier des informations nécessaires est prévu ; aucun connecteur, format, sens de synchronisation ou fichier de référence n’est encore défini. Le calcul du statut de minorité devra suivre la règle de minimisation ci-dessus, sans création d’une entité personne autonome.

**Recommandations à confirmer** : traiter ces échanges séparément du moteur ; prévisualiser les données et erreurs avant import ; identifier doublons et identifiants externes ; définir les mises à jour, annulations et fuseaux ; conserver un résultat d’import compréhensible. Un import ne doit pas confirmer une affectation en contournant les mêmes règles backend. Les formats d’export et les données nécessaires seront établis à partir d’exemples réels anonymisés.

## Questions ouvertes et limites

- Catalogue des types et choix « défenseur requis / non requis » pour chacun ; durées et pauses minimales initiales par type. Règle de transition entre types différents à confirmer : voir le [premier découpage](first-slice-hearing-types.md).
- Échelle de compétences linguistiques, seuils requis par besoin et gestion d’une compétence non renseignée.
- Dispositions pour mineurs, date de référence et règle de calcul du statut lors de l’import, sans déduction juridique automatique. La portée de la demande d’auditoire est déjà validée pour tous les intervenants présents ; elle n’est plus une question ouverte.
- Liste initiale et identifiants/codes du référentiel de langues backend, libellés FR/DE/IT et règles de modification. Le numéro personnel est désormais validé comme numéro de dossier externe alphanumérique de 10 caractères maximum ; préciser casse et caractères acceptés, puis les règles de rapprochement des imports.
- Cycle de vie daté des lieux : remplacer la suppression physique par désactivation et réactivation, avec bornes et conséquences à préciser. Représentation interne du dossier externe sans entité personne autonome.
- Forme des disponibilités et fuseaux horaires ; modalités de prise en compte de la personne auditionnée et du lieu.
- Calcul de proximité : zones, distances ou trajets ; frais, temps d’engagement, nuitées et éventuelles contraintes de déplacement.
- Priorités entre propositions et règles de départage ; éventuel objectif d’équité à distinguer du tirage aléatoire.
- Politique de modification des paramètres et revalidation ; modification/annulation d’une audition déjà confirmée.
- Droits de consultation, organisation, validation et administration ; statut des intervenants externes dans l’application.
- Schémas PostgreSQL et contrats HTTP des auditions, lieux, dossiers et intervenants ; stratégie contre les confirmations concurrentes.
- Formats et rapprochement des imports/exports Outlook, CSV et Excel.

Collecter et afficher uniquement les données nécessaires à la planification. Ne pas journaliser les informations personnelles de l’audition, les motifs sensibles ou les jetons ; utiliser des exemples fictifs dans les tests et la documentation. Les permissions, durées de conservation et règles d’accès aux données doivent être définies avant utilisation réelle.

## Trajectoire fonctionnelle après le premier référentiel

Le référentiel des types est livré, y compris activation/désactivation, filtre, contrôle de version et interface FR/DE/IT. La [prochaine tranche](next-slice-auditions.md) remplace la proposition de référentiel autonome de personnes.

Les lieux sont livrés. L’ordre suivant est : contrat, backend puis interface de création d’une audition à organiser avec ses attributs, sans créneau ni affectations ; intervenants et compétences ; disponibilités ; propositions sans réservation puis confirmation atomique backend. Le rattachement est identifié par le numéro de dossier externe ; sa représentation interne et le défenseur habituel seront définis avant d’appliquer cette préférence. Chaque étape reste une petite PR avec contrat et critères de fin propres.

La PR #32 initiale sur `heard_person` n’a pas été fusionnée. Son implémentation n’est pas retenue : la révision remplace son diff par ce cadrage documentaire, sans table personne, migration V5, scopes `heard-persons.*` ou écran Personnes dans la version proposée. L’historique Git conserve les travaux antérieurs pour consultation ; il ne constitue pas un état fonctionnel à fusionner.

Si l’ancienne version de cette branche a été testée sur une base locale et y a appliqué V5, cette révision documentaire ne l’annule pas. Conserver les données et l’historique Flyway, et diagnostiquer cette base avant une prochaine migration ; ne pas supprimer le volume, effacer la table, réparer l’historique ou réutiliser V5 avec un contenu différent pour contourner le problème.

Les imports/exports, récurrences, calendrier avancé, optimisation financière complète et intégration Entra restent des tâches distinctes. Ne pas annoncer une planification exhaustive tant que ses contraintes et contrôles ne sont pas implémentés et vérifiés.


## Précisions du 1er décembre 2026

Le numéro personnel désigne un **dossier externe alphanumérique de 10 caractères maximum**. La langue de la personne provient d’un **référentiel backend ajustable, traduit en FR/DE/IT**, dont la liste initiale sera fournie par l’utilisateur.

Nouvelle règle demandée pour les lieux d’organisation : **interdire la suppression physique** et proposer une **désactivation à partir d’une date**, réversible. La réactivation peut également être datée, conformément à la réponse de l’utilisateur. Cette règle doit être livrée dans une PR fonctionnelle séparée ; le code actuellement fusionné permet encore DELETE. Les lieux et leurs références historiques doivent être conservés. Aucun déplacement ou annulation automatique d’une audition n’est décidé par cette correction documentaire.


## Référentiel linguistique partagé — décision du 2 décembre 2026

Cette précision remplace les passages antérieurs présentant la liste ou la forme de la référence linguistique comme encore indéfinies.

La langue de la personne sera choisie par l’UUID d’une **variante linguistique**, association d’une langue de base et d’une région facultative. Les compétences futures des interprètes référenceront ces mêmes variantes, avec un niveau sur chaque association interprète–variante. Une région n’est pas une preuve de dialecte ni de compétence ; aucune équivalence automatique entre variantes n’est retenue.

La liste initiale est désormais intégrée : 86 variantes, avec identifiants stables et traductions DE/FR/IT. La normalisation conserve ces données. Une variante sera disponible pour une nouvelle sélection seulement si elle et sa langue de base sont actives ; les anciennes références ne sont pas supprimées. Le [modèle des variantes](language-variants.md) détaille les décisions et les limites. L’interface de gestion séparée constitue une PR distincte du backend ; les auditions et compétences restent à développer.
