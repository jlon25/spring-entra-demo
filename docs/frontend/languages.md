# Gérer les langues, régions et variantes dans Angular

## Accès et organisation

Après connexion, ouvrir **Paramètres → Langues** (allemand **Sprachen**, italien **Lingue**). La route reste `/langues`. Le droit `languages.read` permet la consultation ; `languages.write` permet les créations, modifications, associations et changements d’état. Le backend contrôle chaque requête ; masquer un bouton ne remplace pas une permission.

Trois onglets partagent le référentiel :

- **Variantes linguistiques** : choix métier d’une langue de base et d’une région facultative, avec UUID, code local, trois libellés, indicatif facultatif, état propre et état effectif.
- **Langues de base** : langues communes aux variantes, libellés DE/FR/IT et activation.
- **Régions géographiques** : pays ou zones, avec code et libellés DE/FR/IT, sans activation.

Les 86 variantes initiales conservent leurs UUID, codes et traductions. Les créations personnalisées antérieures restent présentes. Les codes sont immuables après création ; une traduction modifiée ne change pas l’identité de l’objet.

## États et filtres

Les onglets variantes et langues de base affichent **les actifs par défaut**, avec filtres inactifs et tous. Le filtre des variantes utilise leur état effectif :

`effectivement active = variante active ET langue de base active`

Désactiver une langue rend ses variantes indisponibles pour une nouvelle sélection sans modifier leurs drapeaux propres. Sa réactivation ne réactive pas les variantes désactivées individuellement. Une variante dont le parent est inactif peut donc rester dans la liste des inactifs après une réactivation propre ; l’écran en explique la raison. Les régions n’ont pas de filtre d’état.

Aucune suppression physique n’est proposée. Les anciennes références sont conservées ; ces changements ne modifient pas automatiquement les futures auditions ou compétences. Ces deux fonctionnalités restent à développer.

## Création, édition et association

Créer une base et, si nécessaire, une région, puis une variante qui les réutilise. Une variante peut n’avoir aucune région. L’option explicite de création d’une base propre conserve la compatibilité des anciens parcours ; elle ne déduit ni pays ni dialecte à partir du texte.

Les formulaires de libellés sont distincts de l’action **Associer**, qui modifie seulement la langue de base et la région d’une variante. Les bases inactives ne sont pas des cibles possibles pour une nouvelle association. Le changement d’état utilise une confirmation séparée et la version réellement lue.

L’indicatif linguistique facultatif est une métadonnée, sans preuve de compétence d’un interprète. La langue d’interface choisit les libellés affichés sans modifier les données ni les UUID. Les trois traductions restent obligatoires, non blanches et limitées à 160 unités UTF-16 ; les codes des variantes sont limités à 32 caractères, ceux des bases et régions à 64.

En cas de conflit 409, conserver le brouillon jusqu’à une décision explicite. Le rechargement remplace ensuite tous les champs concernés et la version par les valeurs serveur ; réappliquer seulement le changement voulu et confirmer de nouveau. Aucun réessai silencieux.

## Parcours de vérification

1. Ouvrir les variantes, vérifier L001 et L087, puis changer FR/DE/IT : les libellés suivent l’interface sans reconnexion.
2. Créer une langue de base fictive, une région fictive et une variante liée, puis une variante sans région.
3. Modifier une traduction et recharger : UUID, code et association restent stables.
4. Avec **Associer**, modifier la région ou la retirer, sans changer les traductions.
5. Désactiver une variante : elle disparaît des actifs et apparaît parmi les inactifs ; la réactiver pour la revoir.
6. Désactiver une base : vérifier l’état effectif de ses variantes. Réactiver la base et vérifier qu’une variante désactivée individuellement le reste.
7. Ouvrir deux onglets sur le même objet : une écriture périmée doit recevoir un conflit ; vérifier le brouillon, puis le remplacement complet des champs au rechargement explicite.
8. Avec un compte en lecture seule, vérifier consultation possible et écritures refusées. Sans droit de lecture, aucun chargement ne doit être tenté.
9. Vérifier les modales au clavier (Tab, Échap hors opération en cours, restitution du focus) et les listes à 320 pixels CSS. Les contrôles de viewport ne prouvent pas tous les appareils ni le zoom réel.

Utiliser des données fictives : les créations restent enregistrées et aucune suppression n’est disponible.

## Déploiement et dépendance des PR

Cette interface dépend du backend normalisé de la **PR #39**. Fusionner d’abord le backend, puis la PR frontend. Pour tester la branche frontend avant fusion, elle inclut déjà ce backend ; ne pas tenter cet écran avec une ancienne API.

Sauvegarder PostgreSQL, conserver `.env` et les volumes, puis reconstruire depuis la branche voulue :

```sh
docker compose -f compose.yaml -f compose.postgres.yaml -f compose.frontend.yaml up --build --wait --wait-timeout 240
```

Flyway applique V10 une seule fois au démarrage ; V1–V9 restent inchangées. Après le renommage de table, revenir à une ancienne API nécessite une restauration cohérente de la sauvegarde. Ne pas effacer le volume ni changer l’historique Flyway.

Les droits `languages.read` et `languages.write` existent déjà ; aucun nouveau paramètre `.env`. Un ancien JWT ne reçoit pas de nouveaux droits automatiquement : se reconnecter si nécessaire. Le tunnel reste celui des ports 8080, 9000 et 4200.

## Preuves et limites

Les tests Angular avec HTTP simulé vérifient les états, formulaires et erreurs ; ils ne prouvent ni PostgreSQL ni la validation d’un JWT. Les parcours navigateur métier utilisent les vrais services et une base PostgreSQL. Les résultats effectivement obtenus, associés au commit, sont dans la PR et sa CI.

Voir le [contrat API](../api/languages.md) et le [modèle partagé](../domain/language-variants.md). Aucun moteur d’appariement, niveau de compétence, import ou déploiement distant automatique n’est ajouté.
