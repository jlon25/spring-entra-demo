# Gérer les lieux d’audition

La présentation suit le [guide commun des listes](list-presentation.md) : barre **Afficher — filtre actifs/inactifs — Nouveau**, colonnes distinctes pour libellé, programmations et actions, sans colonne État, boutons légers avec icônes. Sur écran large, la largeur de la colonne Actions s’adapte au contenu des trois commandes pour les aligner ; sa largeur mobile reste adaptée aux icônes. **Afficher** consulte le lieu sans écriture ; **Modifier** et l’action de statut exigent le droit d’écriture. Aucune suppression n’est ajoutée.

## Première version

Le sous-menu **Paramètres → Lieu d’audition** ouvre le référentiel des lieux d’audition. L’utilisateur a choisi une première version limitée au **libellé** : aucune adresse, carte ou donnée de réservation n’est demandée.

Ce référentiel contient les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes et le futur calcul des trajets seront gérés séparément.

Avec `hearing-venues.read`, la liste est consultable. Avec `hearing-venues.write`, il est possible de créer un lieu et de modifier son libellé. Le compte local de développement reçoit ces deux droits. Les permissions de l’interface sont des indications ; Spring reste l’autorité.

Les libellés peuvent être identiques : les lieux restent distincts par leur identifiant technique stable. La traduction de l’interface ne transforme pas les libellés enregistrés.

## Parcours d’essai

1. Se connecter puis ouvrir **Paramètres**, puis **Lieu d’audition**. Après V6, les lieux initiaux sont Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich, sauf modification ultérieure de leurs libellés ou suppression effectuée avec une ancienne version.
2. Créer un lieu avec un libellé fictif. Un libellé vide ou supérieur à la limite de 120 unités UTF-16 après normalisation est refusé.
3. Modifier le libellé puis recharger la page : la valeur doit être conservée dans PostgreSQL.
4. Ouvrir la même fiche dans deux onglets connectés. Enregistrer une modification dans l’un, puis tenter une autre dans l’ancien formulaire : le second enregistrement reçoit un conflit.
5. Vérifier que le brouillon reste visible. Recharger explicitement la version serveur avant de réappliquer les changements souhaités.
6. Vérifier les écrans FR/DE/IT, le clavier et l’affichage mobile.

Les formulaires sont des modales avec gestion du focus, annulation par Échap et fermeture bloquée pendant les opérations en cours. Sur mobile, l’action d’édition garde un nom accessible et une cible adaptée ; sur écran plus large, l’icône et le texte sont associés. Les erreurs réseau, de validation, de droits et de concurrence sont distinguées.

La suppression n’est plus disponible. Désactivation et réactivation sont programmables, avec confirmation et contrôle de version. Utiliser des libellés explicitement fictifs pour les essais.

## Mise à jour de la VM

Sauvegarder la base, récupérer la branche de la PR, conserver `.env` et les volumes puis :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Flyway applique V8 au démarrage de l’API : elle ajoute les changements d’état datés et révoque le droit SQL DELETE sur les lieux. Les migrations V1 à V7 déjà appliquées restent inchangées. V6 ajoute les lieux initiaux manquants sans modifier les lignes portant déjà exactement ces libellés. Les redémarrages suivants ne réinitialisent pas les lieux. Aucun nouveau scope n’est nécessaire pour le cycle de vie daté. Si la session possède déjà hearing-venues.read et hearing-venues.write, elle conserve ces droits jusqu’à son expiration.

Un redémarrage du simulateur peut changer sa clé éphémère. Si l’API conserve l’ancienne clé en cache, la recréer puis se reconnecter :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up -d --force-recreate --wait --wait-timeout 240 api
```

Les ports et le tunnel habituels sont conservés. Aucun nouveau paramètre `.env` n’est nécessaire. L’ancienne implémentation de personnes de la PR #32 n’ayant pas été déployée sur la VM, cette mise à jour peut partir de V4 ou d’une version V5/V6/V7 des lieux déjà testée. Pour toute base ayant appliqué une autre V5, voir la [précaution de reprise](../api/hearing-venues.md#stockage-et-reprise) avant de poursuivre.

## Limites et preuves

Les tests unitaires Angular simulent HTTP ; les parcours navigateur métier utilisent les vrais services locaux et PostgreSQL. Les résultats effectivement exécutés sont rapportés dans la PR/CI. Un fichier de test existant ne prouve pas sa réussite.

La sélection d’un lieu dans une audition sera développée séparément. Il n’existe pas encore de contrôle de distance, de réservation ou de capacité. Les informations géographiques, les réservations et les règles de confirmation d’auditions seront définies dans leurs tranches.


## Désactiver ou réactiver à une date

La liste affiche les **Actifs** par défaut, selon le jour courant en Suisse (Europe/Zurich). Le filtre **Inactifs** retrouve les lieux fermés aujourd’hui. Un lieu dont la désactivation est prévue dans le futur reste actif jusqu’à cette date.

1. Créer un lieu fictif puis sélectionner l’action de statut proposée selon son état courant : **Désactiver** (pause) ou **Activer** (triangle). Dans la modale, choisir l’état à appliquer et sa date ; il reste possible de programmer une fermeture puis une réouverture sans attendre la fermeture.
2. Choisir la date d’effet : aujourd’hui ou une date future. La date est inclusive ; aucun changement rétroactif n’est proposé.
3. Vérifier les changements déjà enregistrés dans la modale. Confirmer ou annuler ; Échap annule et restitue le focus au bouton. Les doubles soumissions sont bloquées.
4. Après une désactivation prenant effet aujourd’hui, retrouver le lieu dans Inactifs. Le réactiver aujourd’hui remplace l’état de cette journée et le fait revenir dans Actifs.
5. Pour une fermeture future, programmer ensuite la réactivation à une date ultérieure. Les deux changements sont conservés et survivent au rechargement de la page et au redémarrage.
6. Pour tester un conflit, ouvrir deux onglets ; modifier le libellé dans l’un, puis confirmer une ancienne programmation dans l’autre. Le second enregistrement est refusé. Recharger explicitement la fiche, vérifier la chronologie et confirmer à nouveau.

**Une écriture remplace uniquement le changement à la même date. Les autres dates ne sont jamais annulées implicitement.** Pour neutraliser une fermeture future, programmer un état actif à sa date, puis vérifier les changements ultérieurs. Déplacer un changement exige de neutraliser l’ancienne date avant de programmer la nouvelle.

L’UUID et les références sont conservés. Une fermeture ne supprime ni ne déplace automatiquement aucune audition. Les futurs contrôles de planification devront vérifier la disponibilité à la date de l’audition ; leur politique de traitement des rendez-vous déjà planifiés reste à définir.

Les anciens lieux physiquement supprimés ne sont pas recréés automatiquement par V8. Il faut une restauration ou une recréation explicite si leur récupération est nécessaire. Aucun nouveau paramètre .env ni droit applicatif n’est requis.

## Navigation des paramètres

Le menu principal **Paramètres** regroupe **Types d’audition** et **Lieu d’audition**. Il conserve uniquement les liens autorisés par les droits de consultation du compte et n’apparaît pas si aucun de ces liens n’est accessible. Le backend reste l’autorité pour chaque action.

Le sous-menu est fermé par défaut. Un clic, Entrée ou Espace sur Paramètres l’ouvre ; Tab permet d’atteindre ses liens. Échap le ferme et replace le focus sur Paramètres. Une sélection de lien ou un clic à l’extérieur le ferme également. La langue et la déconnexion restent à droite.

| Français | Allemand | Italien |
| --- | --- | --- |
| Paramètres | Einstellungen | Impostazioni |
| Types d’audition | Anhörungstypen | Tipi di audizione |
| Lieu d’audition | Anhörungsort | Luogo di audizione |

Le bouton **Paramètres** associe une roue dentée au texte traduit ; l’icône est décorative pour les lecteurs d’écran, qui annoncent le libellé du bouton.


## Présentation des détails

La consultation **Afficher** suit la [convention commune](list-presentation.md#consultation-dans-des-champs-en-lecture-seule) : labels au-dessus de champs encadrés en lecture seule, texte sélectionnable/copiable, aucun contrôle de sauvegarde. Les champs restent focalisables ; Fermer et Échap conservent le comportement de retour du focus. Les états et toutes les informations déjà consultables sont conservés. Les formulaires d’édition et leurs validations ne sont pas modifiés par cette harmonisation.
