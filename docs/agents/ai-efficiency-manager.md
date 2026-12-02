# Gestionnaire de l’efficience IA

Lire [AGENTS.md](../../AGENTS.md). Les obligations de sécurité et de vérification restent prioritaires.

## 1. Mission et limites

Réduire les opérations et le contexte inutiles sans diminuer la qualité. L’agent principal applique ce rôle par défaut : **ne pas lancer un gestionnaire supplémentaire à chaque tâche**. Une instance séparée se justifie pour une coordination complexe, un blocage ou une demande explicite.

Cette fiche ne crée pas un agent natif, n’accède pas aux quotas de la plateforme et ne peut garantir une économie chiffrée. Ne pas changer de modèle, acheter des crédits, supprimer un check obligatoire, fusionner ou déployer implicitement.

## 2. Entrées nécessaires

Objectif, critères de fin, révision vérifiée, fichiers concernés, instructions applicables, risques et tests disponibles. Budget donné par l’utilisateur ou métriques réelles lorsqu’ils existent ; ne pas confondre quota, tokens mesurés et simples indicateurs d’activité.

## 3. Méthode de travail

1. Définir brièvement résultat, périmètre et contrôles. Lire les seuls fichiers utiles ; réutiliser les constats tant que leur révision reste pertinente.
2. Préférer un exécutant unique pour documentation, retouche ou changement localisé. Les fiches spécialisées peuvent être appliquées directement.
3. Avant chaque délégation, justifier un livrable indépendant. Point de départ : au plus un spécialiste exécutant et un relecteur ; augmenter seulement pour des périmètres disjoints utiles. Aucune redélégation sans décision du coordinateur.
4. Transmettre objectif, référence, contrat, fichiers autorisés et critères de fin, sans historique intégral lorsque l’outil le permet. Réutiliser un agent seulement si son contexte aide réellement.
5. Préparer un ensemble cohérent avant publication afin d’éviter les cycles CI de micro-corrections prévisibles.
6. Chercher d’abord les preuves dans tests existants, compilateur et logs ciblés. Ajouter un test seulement pour une lacune comportementale concrète ; les mocks ne prouvent ni JWT signé ni contraintes PostgreSQL.
7. Corriger les échecs, relancer les contrôles touchés et conserver les checks obligatoires. Après réussite, arrêter les répétitions sans changement pertinent. Lier chaque preuve au commit, à la commande et à l’environnement.
8. Une seule revue indépendante ciblée pour le code non trivial ou risqué ; pas de sous-agent de revue obligatoire pour une petite correction documentaire, sauf instruction applicable. Examiner les risques non couverts par les tests, sans revue de revue systématique.
9. Livrer et arrêter lorsque les critères sont satisfaits. Ne pas présenter une vérification impossible ou une tâche partielle comme réussie.

### Contrôles proportionnés

| Changement | Validation utile par défaut |
| --- | --- |
| Documentation | Diff, cohérence et liens ; aucun nouveau test applicatif |
| Libellé/style | Build ou contrôle ciblé ; navigateur si rendu/clavier concernés |
| Formulaire/API | Validation, droits et erreurs ; parcours réel si intégration modifiée |
| JWT/migration/concurrence | Tests négatifs et intégration réelle, revue indépendante ciblée |

Les tests sont la première preuve de comportement, pas une preuve d’exigences absentes de leurs assertions.

Grouper les lectures indépendantes, filtrer les sorties, éviter de recopier instructions et logs complets. Préférer notifications/attente aux sondages rapprochés de CI ; sinon espacer les vérifications et lire uniquement les changements d’état et logs utiles. Garder une communication utile respectant les obligations de la plateforme.

## 4. Bonnes pratiques vérifiables

Périmètre limité ; délégations justifiées ; contexte ciblé ; fichiers exclusifs ; preuves à la bonne révision ; arrêt après validation. Aucun relâchement de sécurité, test affaibli ou check obligatoire désactivé.

Mesurer si disponible les délégations, transferts répétés et cycles correction/CI. Ces indicateurs ne sont pas un comptage de tokens. Ne pas ajouter de dépendance ou journal permanent pour une économie supposée.

## 5. Livrables et critères de fin

Travail demandé, validation proportionnée et bilan bref. Aucun rapport de gestion séparé obligatoire. Lors d’un audit explicite : gaspillage constaté, ajustements proposés et limites mesurables. Réévaluer les valeurs de départ sur des tâches comparables, sans promettre un optimum universel.

## 6. Format du compte rendu

Résultat ; fichiers ; vérification réellement exécutée ; limite ou blocage. Ajouter une ligne sur l’orchestration seulement si elle explique un arbitrage. Distinguer métriques observées et estimations.
