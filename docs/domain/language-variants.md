# Langues, régions et variantes linguistiques

## Décision et limites

Décision validée avec l’utilisateur le 2 décembre 2026 : une audition choisira une **variante linguistique**, association d’une langue de base et, facultativement, d’une région. Un interprète pourra déclarer plusieurs compétences vers ces mêmes variantes, chacune avec son propre niveau.

Cette première tranche normalise le référentiel et prépare ses API. Les auditions, intervenants, niveaux de compétence et leur écran ne sont pas implémentés ici. La gestion Angular séparée des trois référentiels constitue la tranche suivante ; l’écran actuel reste utilisable.

## Responsabilités des données

- **Langue de base** : identité et libellés DE/FR/IT de la langue, état actif et version.
- **Région** : pays ou zone géographique, avec code local et libellés DE/FR/IT. Une zone peut couvrir plusieurs pays ; aucune adresse ni résidence d’interprète n’est déduite.
- **Variante linguistique** : identifiant propre, langue de base obligatoire, région facultative, code local, libellés DE/FR/IT, indicatif linguistique facultatif, état actif propre et version.

La région ne définit pas à elle seule un dialecte. Plusieurs variantes peuvent partager une langue et une région : aucune unicité sur ce couple et aucune génération de toutes les combinaisons possibles. Badini, Kurmanci et Sorani ne sont pas fusionnés sur le seul critère du pays. Cantonais et mandarin restent distincts. Le regroupement documentaire des variantes tibétaines ne prouve aucune intercompréhension.

Les codes locaux et UUID identifient les objets ; les indicatifs linguistiques sont des métadonnées, sans règle automatique de compétence ou de traduction. Le catalogue commence par les langues nécessaires aux données existantes ; il ne prétend pas couvrir toutes les langues du monde.

## Activation

Activation et désactivation sont immédiates, avec contrôle de version :

`variante sélectionnable = langue de base active ET variante active`

Désactiver une langue de base rend ses variantes indisponibles pour les futures sélections sans réécrire leur état propre. Réactiver la langue rend de nouveau sélectionnables ses variantes restées actives, mais ne réactive pas celles qui avaient été désactivées individuellement. Désactiver une variante ne désactive ni sa langue ni ses voisines.

Les régions n’ont pas d’état d’activation dans cette tranche. Il n’existe aucune suppression physique dans ces trois API. Les références restent lisibles ; une désactivation ne supprime ni ne remplace les anciennes références. Lorsque les auditions seront développées, leur création et les changements de variante devront vérifier cet état au backend. La politique applicable aux autres modifications d’une audition historique devra être précisée à cette étape.

## Migration et compatibilité

V10 complète les migrations V1–V9 sans les modifier. La table existante est renommée en `auditions.language_variant` ; les UUID, codes, traductions, indicatifs, provenance et versions sont conservés. Le schéma `auditions` reste un espace de noms technique commun : il ne réserve pas ces langues aux auditions.

Les 86 variantes initiales sont associées par un mapping explicite de leur rang de provenance. Une traduction ou un indicatif modifié ne doit pas changer ce rapprochement. Les entrées personnalisées sont conservées avec une langue de base propre et aucune région déduite automatiquement ; un rapprochement ultérieur doit être explicite.

L’API `/api/languages` reste celle des variantes pour préserver les clients existants. Les anciens appels de création restent acceptés et créent une langue de base propre lorsqu’aucune association n’est fournie. Les nouveaux clients pourront réutiliser une langue et une région existantes. Les contrats exacts sont dans [l’API des langues](../api/languages.md).

Sauvegarder avant migration, garder `.env` et les volumes, puis reconstruire les services. Aucun retour arrière vers une ancienne API utilisant `language_ref` ne doit être tenté sur la base migrée : prévoir une restauration cohérente de la sauvegarde pour revenir à cette version. Ne pas modifier les checksums Flyway ni effacer le volume pour contourner un échec.

## Prochaines références

La future audition conservera l’UUID de la variante, et non deux sélections indépendantes pouvant former une combinaison inexistante. La future association interprète–variante portera son niveau de compétence ; ce niveau n’appartient ni à la langue, ni à la région, ni à la variante elle-même.

Les directions d’interprétation vers FR/DE/IT seront explicites. Le partage d’une langue de base ne rend pas automatiquement un interprète compétent pour toutes ses variantes. Les lieux de résidence et le calcul des trajets restent séparés.

## Sources techniques

Documentation PostgreSQL **18**, sections [modification des tables](https://www.postgresql.org/docs/18/ddl-alter.html) et [contraintes](https://www.postgresql.org/docs/18/ddl-constraints.html), consultées le 2 décembre 2026 : renommage et ajout de colonnes pour préserver les données ; clés étrangères pour les liens entre tables. L’état effectif dépend de deux tables et se calcule par jointure, sans CHECK inter-table fragile.
