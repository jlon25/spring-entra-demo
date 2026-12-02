# Gérer les langues dans Angular

## Accès et données

Après connexion, ouvrir **Paramètres → Langues** (allemand **Sprachen**, italien **Lingue**). Le lien apparaît avec languages.read ; la création et la modification exigent languages.write. Le backend vérifie chaque requête. Un accès direct à /langues sans droit de lecture doit expliquer le refus, sans charger les données.

Le référentiel commun comporte les 86 entrées initiales et leurs libellés DE/FR/IT. La langue d’interface choisit le libellé affiché, sans modifier la langue métier, l’UUID ou les autres traductions. Les libellés proviennent de la liste nettoyée fournie par l’utilisateur ; ils ne sont pas corrigés silencieusement.

Le code local identifie une entrée et ne change pas en édition. L’indicatif linguistique facultatif est une métadonnée : il ne prouve pas une compétence d’interprétation et peut être partagé par plusieurs entrées. Un indicatif manquant n’empêche pas la consultation. Aucun bouton de suppression ou d’activation n’est introduit.

## Parcours de vérification

1. Ouvrir la liste et vérifier notamment les codes L001 et L087.
2. Changer la langue de l’interface FR/DE/IT : le libellé affiché doit suivre le choix sans reconnexion.
3. Avec un droit d’écriture, créer une entrée fictive avec un code unique et les trois libellés ; l’indicatif peut rester vide.
4. Modifier une traduction, enregistrer puis recharger : les données doivent rester dans PostgreSQL, avec le même UUID et le même code.
5. Vérifier les refus locaux : libellé vide ou dépassant 160 unités UTF-16 après normalisation, code invalide et indicatif autre que deux ou trois lettres minuscules.
6. Vérifier un code déjà utilisé : le formulaire de création doit rester ouvert et permettre de choisir un autre code.
7. Ouvrir la même entrée dans deux onglets. Modifier dans l’un puis enregistrer l’ancien formulaire dans l’autre : le second doit expliquer le conflit et conserver le brouillon tant qu’aucun rechargement n’est demandé. Le rechargement explicite annoncé remplace ensuite tous les champs par les valeurs serveur : vérifier les autres traductions, réappliquer uniquement la modification voulue puis confirmer à nouveau.

Les formulaires sont des modales accessibles : navigation Tab, fermeture Échap hors opération en cours et restitution du focus. Vérifier aussi la consultation en lecture seule et l’affichage à 320 pixels CSS. Les tests automatisés de viewport ne prouvent pas le zoom réel ni tous les appareils.

Utiliser des entrées fictives : les données créées restent enregistrées, aucune suppression n’est disponible.

## Mise à jour de la VM

Cette livraison réintègre le backend des langues qui avait été fusionné dans une ancienne branche au lieu de master. **Reconstruire aussi l’API et le simulateur**, pas uniquement le frontend.

Après sauvegarde PostgreSQL et récupération de la branche de la PR :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Conserver .env et les volumes. V9 crée le référentiel si elle n’est pas encore appliquée ; son contenu reste identique à la PR #36. Aucun nouveau numéro de migration ni changement de checksum n’est nécessaire pour l’écran.

**Se déconnecter puis se reconnecter** : les anciens JWT ne possèdent pas forcément languages.read et languages.write. En l’absence de ces droits, le menu reste masqué. Le simulateur reconstruit émet les droits requis ; aucun nouveau paramètre .env.

Les ports et le tunnel existants restent valables, avec le port frontend 4200. Aucun déploiement n’est effectué automatiquement par l’agent.

## Preuves et limites

Les tests Angular simulent HTTP ; les tests navigateur métier utilisent les vrais services et PostgreSQL. Les résultats réellement exécutés sont détaillés dans la PR/CI. Aucune présence de fichier ne constitue à elle seule une preuve de réussite.

Le [contrat API](../api/languages.md) décrit UUID, code local, indicatif facultatif, données initiales et validations. L’utilisation des langues par les auditions et les compétences des interprètes reste une fonctionnalité future.
