# Gérer les lieux d’audition

## Première version

Le sous-menu **Paramètres → Lieu d’audition** ouvre le référentiel des lieux d’audition. L’utilisateur a choisi une première version limitée au **libellé** : aucune adresse, carte ou donnée de réservation n’est demandée.

Ce référentiel contient les **lieux d’organisation des auditions**. Les lieux de résidence des interprètes et le futur calcul des trajets seront gérés séparément.

Avec `hearing-venues.read`, la liste est consultable. Avec `hearing-venues.write`, il est possible de créer un lieu et de modifier son libellé. Le compte local de développement reçoit ces deux droits. Les permissions de l’interface sont des indications ; Spring reste l’autorité.

Les libellés peuvent être identiques : les lieux restent distincts par leur identifiant technique stable. La traduction de l’interface ne transforme pas les libellés enregistrés.

## Parcours d’essai

1. Se connecter puis ouvrir **Paramètres**, puis **Lieu d’audition**. Après V6, les lieux initiaux sont Altstätten, Basel, Bern, Boudry, Chiasso, Wabern et Zürich, sauf modification ultérieure de leurs libellés ou suppression.
2. Créer un lieu avec un libellé fictif. Un libellé vide ou supérieur à la limite de 120 unités UTF-16 après normalisation est refusé.
3. Modifier le libellé puis recharger la page : la valeur doit être conservée dans PostgreSQL.
4. Ouvrir la même fiche dans deux onglets connectés. Enregistrer une modification dans l’un, puis tenter une autre dans l’ancien formulaire : le second enregistrement reçoit un conflit.
5. Vérifier que le brouillon reste visible. Recharger explicitement la version serveur avant de réappliquer les changements souhaités.
6. Vérifier les écrans FR/DE/IT, le clavier et l’affichage mobile.

Les formulaires sont des modales avec gestion du focus, annulation par Échap et fermeture bloquée pendant les opérations en cours. Sur mobile, l’action d’édition garde un nom accessible et une cible adaptée ; sur écran plus large, l’icône et le texte sont associés. Les erreurs réseau, de validation, de droits et de concurrence sont distinguées.

La suppression définitive est disponible avec le droit d’écriture ; aucune désactivation n’est proposée. Utiliser des libellés explicitement fictifs pour les essais.

## Mise à jour de la VM

Sauvegarder la base, récupérer la branche de la PR, conserver `.env` et les volumes puis :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Flyway applique les migrations jusqu’à V7 au démarrage de l’API. V7 accorde le droit SQL DELETE sur les lieux ; V5 et V6 déjà appliquées restent inchangées. V6 ajoute les lieux initiaux manquants sans modifier les lignes portant déjà exactement ces libellés. Les redémarrages suivants ne réinitialisent pas les lieux. Le simulateur reconstruit émet les nouveaux droits ; se déconnecter puis se reconnecter. Un ancien JWT ne reçoit pas les nouveaux scopes automatiquement.

Un redémarrage du simulateur peut changer sa clé éphémère. Si l’API conserve l’ancienne clé en cache, la recréer puis se reconnecter :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up -d --force-recreate --wait --wait-timeout 240 api
```

Les ports et le tunnel habituels sont conservés. Aucun nouveau paramètre `.env` n’est nécessaire. L’ancienne implémentation de personnes de la PR #32 n’ayant pas été déployée sur la VM, cette mise à jour peut partir de V4 ou d’une version V5/V6 des lieux déjà testée. Pour toute base ayant appliqué une autre V5, voir la [précaution de reprise](../api/hearing-venues.md#stockage-et-reprise) avant de poursuivre.

## Limites et preuves

Les tests unitaires Angular simulent HTTP ; les parcours navigateur métier utilisent les vrais services locaux et PostgreSQL. Les résultats effectivement exécutés sont rapportés dans la PR/CI. Un fichier de test existant ne prouve pas sa réussite.

La sélection d’un lieu dans une audition sera développée séparément. Il n’existe pas encore de contrôle de distance, de réservation ou de capacité. Les informations géographiques et le cycle de vie seront définis avant de promettre ces comportements.


## Supprimer un lieu

1. Sur un lieu fictif, sélectionner **Supprimer** : icône et texte sur ordinateur, icône avec nom accessible sur mobile.
2. Vérifier le libellé dans la modale et le caractère définitif de l’action. Annuler ou appuyer sur Échap conserve le lieu ; le focus retourne au bouton.
3. Confirmer explicitement. L’application transmet la version lue, bloque les doubles soumissions et retire la ligne après succès. Recharger la page pour vérifier la persistance de la suppression.
4. Pour vérifier un conflit, ouvrir le lieu dans deux onglets. Modifier dans l’un puis confirmer une ancienne suppression dans l’autre : celle-ci doit être refusée. Recharger explicitement la version serveur puis confirmer à nouveau seulement après vérification.

Un lieu déjà supprimé est signalé comme absent et la liste est actualisée. Une suppression refusée conserve la modale et n’est jamais relancée automatiquement. Un conflit peut signaler une modification concurrente ou une référence qui empêche la suppression ; recharger ne contourne pas une référence existante. La sécurité du backend reste obligatoire même si le bouton n’est pas visible pour un compte en lecture seule.

Les sept lieux initiaux peuvent aussi être supprimés et ne sont pas recréés au redémarrage. La suppression ne se répare pas en revenant à une ancienne version de l’application : sauvegarder la base avant les essais. Aucun changement de `.env` ni nouveau scope n’est requis.


## Navigation des paramètres

Le menu principal **Paramètres** regroupe **Types d’audition** et **Lieu d’audition**. Il conserve uniquement les liens autorisés par les droits de consultation du compte et n’apparaît pas si aucun de ces liens n’est accessible. Le backend reste l’autorité pour chaque action.

Le sous-menu est fermé par défaut. Un clic, Entrée ou Espace sur Paramètres l’ouvre ; Tab permet d’atteindre ses liens. Échap le ferme et replace le focus sur Paramètres. Une sélection de lien ou un clic à l’extérieur le ferme également. La langue et la déconnexion restent à droite.

| Français | Allemand | Italien |
| --- | --- | --- |
| Paramètres | Einstellungen | Impostazioni |
| Types d’audition | Anhörungstypen | Tipi di audizione |
| Lieu d’audition | Anhörungsort | Luogo di audizione |

Le bouton **Paramètres** associe une roue dentée au texte traduit ; l’icône est décorative pour les lecteurs d’écran, qui annoncent le libellé du bouton.
