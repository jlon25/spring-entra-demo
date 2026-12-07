# Gérer les langues et leurs associations

La liste suit le [guide commun de présentation](list-presentation.md) : barre **Afficher — filtre — Nouveau**, colonnes **Libellé / Langue de base / Région géographique / Actions** pour les associations, actions **Afficher**, **Modifier** et **Activer/Désactiver** selon les capacités du référentiel. Les langues et régions n’acquièrent aucune suppression.

Les trois onglets utilisent une présentation neutre avec indicateur souligné et navigation clavier, distincte des boutons d’action. Déplacer le focus avec les flèches ou Début/Fin, puis sélectionner avec Entrée/Espace. Sur mobile, le résumé reste consultable intégralement via Afficher.

## Accès et trois onglets

Après connexion, ouvrir **Paramètres → Langues**, route `/langues`. La consultation exige `languages.read` ; les écritures exigent aussi `languages.write`. Le backend contrôle chaque appel.

- **Associations langue–région** : combinaisons d’une langue et d’une région facultative, avec activation.
- **Langues** : création et modification des traductions DE/FR/IT, avec activation.
- **Régions** : création et modification des traductions DE/FR/IT, sans activation.

Les codes des langues et régions sont définis à leur création et restent immuables. Chaque traduction est obligatoire, non blanche et limitée à 160 unités UTF-16. Une région peut être un pays ou une zone géographique ; elle ne prouve pas une variété dialectale.

## Créer ou modifier une association

Le formulaire **Nouvelle association langue–région** contient uniquement :

1. Une liste de **langues existantes**, avec sélection obligatoire d’une langue active.
2. Une liste de **régions**, avec l’option sans région.
3. Un **aperçu automatique**, dans la langue d’interface.

Exemple : langue Arabe, région Maroc → **Arabe (Maroc)**. Sans région → **Arabe**. Aucun code, indicatif linguistique ni traduction libre ne se saisit sur cette association. Une langue manquante se crée d’abord dans l’onglet Langues ; aucune création implicite n’est proposée.

La modification de l’association change ses références, avec la version réellement lue. Les traductions se modifient exclusivement dans les onglets Langues ou Régions. Elles se répercutent sur l’affichage des associations au prochain chargement, sans changer leurs UUID, liens ni versions propres.

Les détails sont en lecture seule. Les anciennes traductions stockées sur les variantes ne pilotent plus l’affichage et restent conservées comme données historiques. Le code technique des nouvelles associations est généré par le serveur.

## États et filtres

Les onglets associations et langues affichent les **actifs par défaut**, avec filtres inactifs et tous. Le filtre des associations utilise leur état effectif :

`effectivement active = association active ET langue active`

Désactiver une langue rend ses associations indisponibles pour une nouvelle sélection sans changer leurs drapeaux propres. Sa réactivation ne réactive pas les associations désactivées individuellement. Réactiver une association ne force pas sa langue ; l’écran explique pourquoi elle peut rester effectivement inactive.

Les régions n’ont pas de filtre d’état. Aucune suppression physique ; aucune désactivation ne supprime les anciennes références. Les auditions et compétences d’interprètes restent des fonctionnalités futures.

## Conflits et accessibilité

Sur conflit 409, conserver le brouillon jusqu’au choix explicite de recharger. Le rechargement remplace toutes les références et la version de l’association, ou toutes les traductions et la version du référentiel concerné. Réappliquer seulement le changement voulu, puis confirmer ; aucun réessai silencieux.

Les modales restent utilisables au clavier : Tab/Shift+Tab, Échap hors opération en cours et restitution du focus. Les actions ont un nom accessible et restent disponibles à partir de 320 pixels CSS. Le changement FR/DE/IT actualise les traductions, l’aperçu et les messages sans effacer le brouillon. Une simulation de viewport ne prouve pas tous les appareils ni le zoom réel.

## Parcours de vérification

1. Créer une langue fictive avec trois traductions et une région fictive avec trois traductions.
2. Créer une association : vérifier les deux listes, l’aperçu et l’absence de champs code, indicatif ou libellés libres.
3. Essayer sans langue : la création est refusée. Créer sans région : le libellé contient seulement la langue.
4. Changer FR/DE/IT : les références et libellés composés suivent la langue d’affichage, sans changer d’UUID.
5. Modifier une traduction de langue, puis une traduction de région ; recharger les associations et vérifier l’affichage composé, avec liens inchangés.
6. Modifier une association pour changer ou retirer sa région ; vérifier le libellé obtenu.
7. Désactiver une association, la retrouver parmi les inactifs et la réactiver. Vérifier aussi le cas d’une langue inactive et l’indépendance des deux états propres.
8. Dans deux onglets, provoquer un conflit sur la même association ; vérifier brouillon puis remplacement complet au rechargement explicite.
9. Vérifier consultation en lecture seule, refus des écritures sans scope, clavier, textes longs et largeurs 320, 390, 768, 1024, 1440 et 1920 pixels.

Utiliser uniquement des données fictives : les créations restent enregistrées et aucune suppression n’est disponible.

## Mise à jour de la VM

La PR #39 est déjà fusionnée dans master. La PR #40 est alignée sur master et simplifie maintenant le contrat d’écriture des associations. Reconstruire **API et frontend ensemble**, même si l’objectif initial est ergonomique :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Conserver `.env` et les volumes. Cette révision ne modifie aucune migration V1–V10 et n’ajoute aucune migration. Si V10 est déjà appliquée, elle ne doit pas être rejouée. Une base plus ancienne recevra la V10 inchangée au démarrage ; sauvegarder avant une évolution de schéma.

Aucun nouveau scope ni paramètre `.env`. Le tunnel des ports 8080, 9000 et 4200 reste valable. L’ancien frontend de saisie libre et la nouvelle API ne doivent pas être déployés séparément.

## Preuves et limites

Les tests Angular avec HTTP simulé vérifient formulaires, états et erreurs, sans prouver PostgreSQL ni JWT. Les tests d’intégration et parcours navigateur métier utilisent PostgreSQL et des JWT signés. Les résultats réellement exécutés et leur commit figurent dans la PR/CI.

Voir le [contrat API](../api/languages.md) et le [modèle partagé](../domain/language-variants.md). Aucun moteur d’appariement, import, modèle dialectal ou déploiement automatique n’est ajouté.


## Présentation des détails

La consultation **Afficher** suit la [convention commune](list-presentation.md#consultation-dans-des-champs-en-lecture-seule) : labels au-dessus de champs encadrés en lecture seule, texte sélectionnable/copiable, aucun contrôle de sauvegarde. Les champs restent focalisables ; Fermer et Échap conservent le comportement de retour du focus. Les états et toutes les informations déjà consultables sont conservés. Les formulaires d’édition et leurs validations ne sont pas modifiés par cette harmonisation.
