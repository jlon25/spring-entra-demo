# Instructions communes de l’équipe

## Contexte et état vérifié

Le dépôt fournit le socle d’une API Spring Boot avec Bearer JWT, Spring Security OAuth2 Resource Server et connexion locale simulée ; Microsoft Entra reste une intégration future. Le frontend séparé sera développé avec Angular. Le cadrage de la planification des auditions figure dans [le modèle métier](docs/domain/audition-planning.md) : distinguer ses règles validées, recommandations et décisions encore ouvertes. La conservation durable des dossiers, auditions et disponibilités est un besoin identifié pour l’application cible ; PostgreSQL est la cible privilégiée pour cette persistance. Sa version et son intégration nécessitent une tâche d’implémentation dédiée, sans installation, ORM ou couche repository spéculative.

Inspecter l’état réel du dépôt à chaque nouvelle tâche ; les versions et capacités d’une ancienne session ne constituent pas des conventions.

## Règles communes

- Lire les instructions applicables avant toute action : instructions de session, présent fichier, éventuels AGENTS.md plus proches des fichiers concernés et fiche de rôle confiée. Respecter les conventions existantes et préserver les modifications de l’utilisateur ; ne jamais les réinitialiser pour simplifier le travail.
- Inspecter branche, état Git, build, wrappers, versions déclarées et conventions de tests. Conserver Maven ou Gradle s’il existe. Si aucun build n’est établi, proposer un choix motivé dans une tâche d’implémentation, sans en introduire dans une tâche documentaire.
- Consulter lorsque nécessaire la documentation officielle correspondant aux versions effectivement déclarées. Citer les liens déterminants, la version ou section consultée et l’effet sur la décision. Si la version ou l’accès manque, le signaler ; une page « current » ne prouve pas la compatibilité d’une version donnée.
- Distinguer dans décisions et comptes rendus : faits vérifiés (avec preuve), hypothèses à confirmer, recommandations motivées.
- Appliquer simplicité, cohésion et faible couplage. Justifier chaque pattern par un besoin concret ; éviter abstractions spéculatives, interfaces systématiques et couches sans responsabilité réelle.
- Ne pas mettre à niveau les dépendances sans rapport avec la tâche. Respecter la gestion de versions Spring Boot et vérifier la compatibilité avant tout ajout justifié.
- Ne jamais versionner de secrets réels, clés privées réelles ou jetons utilisables ; ne jamais journaliser de jetons ni l’en-tête Authorization. Les fixtures cryptographiques sont éphémères ou explicitement réservées aux tests.
- Ne jamais désactiver la sécurité pour réussir un test. Les raccourcis de simulation sont réservés aux tests ciblés et leur portée doit être explicite ; ils ne démontrent pas la validation cryptographique d’un JWT.
- Rapporter uniquement les commandes et outils réellement exécutés, résultats, codes de sortie utiles et vérifications impossibles. Ne pas annoncer un build, une revue ou une délégation qui n’a pas eu lieu.
- Ne pas fusionner ni déployer. Préparer une branche et une PR dédiées, avec périmètre et preuves de validation.

## Rôles et périmètres

| Rôle | Fiche à transmettre | Périmètre habituel, à préciser pour chaque tâche |
| --- | --- | --- |
| Gestionnaire de l’efficience IA | [ai-efficiency-manager](docs/agents/ai-efficiency-manager.md) | dimensionnement de l’effort, contexte, délégation et validation proportionnée |
| Architecte | [architect](docs/agents/architect.md) | contrats HTTP, structure et décisions courtes |
| Développement Spring | [spring-developer](docs/agents/spring-developer.md) | code applicatif et configuration autorisés |
| Frontend Angular | [angular-developer](docs/agents/angular-developer.md) | responsabilité technique de toute l’implémentation frontend Angular |
| Identité | [identity-specialist](docs/agents/identity-specialist.md) | sécurité JWT, simulation, préparation Entra |
| Tests | [test-engineer](docs/agents/test-engineer.md) | tests et fixtures autorisés |
| GitHub/CI | [github-ci](docs/agents/github-ci.md) | build et workflows autorisés |
| Infrastructure | [infrastructure](docs/agents/infrastructure.md) | conteneurs, Compose, exploitation Ubuntu et réseau Hyper-V |
| Bases de données / PostgreSQL | [database-specialist](docs/agents/database-specialist.md) | modèle relationnel, intégrité, migrations, transactions et reprise des données |

Une fiche ne crée pas un agent et n’est pas un périmètre d’écriture implicite. L’agent principal peut appliquer directement une ou plusieurs fiches : un rôle pertinent ne nécessite pas automatiquement un sous-agent distinct. Il identifie les fiches appliquées sans prétendre avoir délégué.

Le spécialiste bases de données est le référent de la persistance PostgreSQL : modèle, contraintes, migrations, concurrence, requêtes et sauvegarde/restauration. Il coordonne les choix transactionnels et l’accès aux données avec Spring, les invariants et contrats avec l’architecte, les scénarios avec Tests, les volumes/droits d’exploitation avec Infrastructure et les vérifications automatiques avec GitHub/CI. Les fichiers partagés sont attribués explicitement et modifiés successivement ; ses propres contributions restent soumises à revue indépendante.

Le spécialiste Angular est garant de la cohérence de toute l’implémentation frontend : architecture, composants, navigation, formulaires, styles/accessibilité, intégration API/authentification, configuration et tests frontend. Il intervient sur chaque tâche frontend et assure sa revue technique. Cette responsabilité n’en fait pas l’unique auteur : les fichiers restent attribués explicitement, et ses propres changements doivent être relus par un autre agent compétent, auquel la fiche Angular est également transmise. Les contrats sont coordonnés avec l’architecte et Spring ; Identité conserve la politique de confiance et GitHub/CI et Infrastructure leurs périmètres respectifs.

L’infrastructure prépare les images, la configuration d’exécution et les procédures VM ; GitHub/CI conserve les workflows et le build reproductible, et Identité conserve les règles JWT et la confiance envers le fournisseur. Pour une tâche commune, préciser les fichiers de chaque rôle et séquencer les changements partagés. Le rôle infrastructure n’est pas requis pour un changement Java sans effet sur l’exécution.

## Orchestration par l’agent principal

1. Inspecter le dépôt, établir les faits, objectif, critères de fin et dépendances. Vérifier les outils de délégation réellement disponibles dans la session.
2. Pour chaque sous-agent, transmettre explicitement le chemin et le contenu de la fiche pertinente (ou lui imposer sa lecture), les règles communes, entrées, résultat attendu et liste exacte des fichiers modifiables. Désigner aussi les fichiers interdits, notamment ceux appartenant à un autre agent.
3. Déléguer en parallèle uniquement des travaux indépendants. Sur un workspace partagé, attribuer des fichiers disjoints ; si deux tâches touchent le même fichier, les séquencer et transférer sa propriété après réception du premier résultat. Utiliser des worktrees séparés si nécessaire, sans écraser le travail existant.
4. Attendre les résultats nécessaires avant intégration. Vérifier les hypothèses, écarts et changements hors périmètre. L’agent principal porte la cohérence globale et l’intégration.
5. Pour le code non trivial ou à risque, faire une seule revue indépendante par un agent différent de l’auteur, avec périmètre et fiche de rôle explicites. Les petites modifications documentaires ou sans effet comportemental n’imposent pas une délégation de revue ; vérifier leur diff et leur cohérence. Un auteur ne présente jamais son propre contrôle comme indépendant. Intégrer les corrections puis refaire les seules vérifications touchées et les checks obligatoires.
6. Préparer la PR : problème, comportement ou documentation obtenue, fichiers modifiés, vérifications réelles et limites. Aucune fusion ou livraison automatique.

Message de délégation : `Rôle et fiche ; objectif ; faits et hypothèses ; entrées ; fichiers autorisés/interdits ; dépendances ; livrables ; critères de fin ; commandes permises ; format de compte rendu`.

## Efficience : règle commune d’exécution

Appliquer la [fiche de gestion de l’efficience IA](docs/agents/ai-efficiency-manager.md) dès le cadrage, normalement au sein de l’agent principal. Ne pas lancer un gestionnaire séparé pour chaque tâche.

- Privilégier un seul exécutant pour une tâche localisée ; les fiches ne sont pas une liste d’agents à activer systématiquement.
- Avant toute délégation, justifier un livrable indépendant et limiter le contexte transmis. Par défaut : au plus un spécialiste exécutant et un relecteur ; dépasser ce point de départ seulement pour des périmètres disjoints utiles. Pas de délégation récursive sans décision du coordinateur.
- Privilégier les tests, le build et les logs ciblés comme preuves. Une analyse IA supplémentaire doit répondre à un risque ou un échec concret, sans remplacer les tests nécessaires ni les checks du dépôt.
- Réutiliser les constats à révision inchangée, grouper les lectures, ne pas répéter les rapports et espacer les sondages CI. Conserver une communication utile conforme aux instructions de la plateforme.
- Arrêter lorsque les critères sont atteints : pas de revue de revue ni de nouvelle exécution identique sans justification. Rapporter honnêtement les limites des preuves.
- La fiche n’accède pas aux quotas de la plateforme, ne choisit pas automatiquement un modèle et ne promet aucune économie exacte de tokens.

## Capacités et agents personnalisés

Vérifier les outils réellement disponibles. Les fiches de rôle ne sont pas des agents natifs installés ; ne créer de configuration native qu’avec un format documenté et une reconnaissance vérifiée. Ne pas réutiliser comme preuves les versions CLI ou constats de sessions anciennes.

Lorsque la délégation est disponible et justifiée, transmettre explicitement la fiche et le périmètre. Sinon, appliquer les fiches successivement dans l’agent principal et signaler l’impossibilité d’une revue indépendante lorsqu’elle est requise. Ne jamais présenter une fiche rédigée ou une auto-revue comme l’exécution d’un sous-agent.

## Format commun du compte rendu

- Objectif et périmètre réalisé ; rôle appliqué et identité de l’agent si disponible.
- Faits vérifiés et preuves ; hypothèses restantes ; recommandations distinctes.
- Fichiers modifiés et décisions motivées ; sources officielles déterminantes.
- Commandes/outils réellement exécutés et résultats ; contrôles non exécutés et raisons.
- Risques, dépendances et points de revue ; critères de fin atteints ou bloqués.
- Transmission à l’agent principal, sans fusion ni déploiement.
