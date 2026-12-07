# Langues, régions et associations

## Décision

Une audition choisira une **association langue–région** possédant son UUID propre : langue obligatoire, région facultative. Un interprète pourra déclarer plusieurs compétences vers ces mêmes associations, avec un niveau propre à chaque compétence.

La révision UX de la PR #40 simplifie la décision initiale du 2 décembre 2026 : les associations n’ont plus de libellés libres indépendants. Leur affichage est calculé depuis les traductions des références. Les auditions, intervenants, niveaux et directions d’interprétation restent à développer.

## Responsabilités

| Objet | Données éditables |
| --- | --- |
| Langue | Code local à la création, traductions DE/FR/IT, activation. |
| Région | Code local à la création, traductions DE/FR/IT. |
| Association | Langue existante obligatoire, région existante facultative, activation. |

Chaque objet conserve UUID et version ; les codes sont immuables. Le code d’une nouvelle association est généré par le serveur et ne se saisit pas dans son formulaire. Une langue manquante se crée explicitement dans l’onglet Langues ; aucune base implicite n’est créée lors de l’association.

Dans chaque langue d’interface, l’affichage est **langue (région)** ou **langue** sans région. Modifier une traduction actualise l’affichage sans modifier UUID, liens ni version propre de l’association. Les anciennes traductions de variante restent conservées en stockage comme données historiques ; elles ne pilotent plus cet affichage.

Une région est un pays ou une zone, éventuellement transnationale, et non une preuve de dialecte. Aucun produit cartésien ni équivalence automatique n’est construit. Les variantes héritées ne sont pas fusionnées ou dédupliquées dans cette révision. Un véritable besoin de distinction dialectale fera l’objet d’un modèle explicite ; il ne doit pas être dissimulé dans un libellé libre d’association.

Le catalogue commence par les données nécessaires à la liste existante, sans prétendre couvrir toutes les langues du monde. Les lieux de résidence des interprètes et le calcul des trajets sont séparés de ces régions linguistiques.

## Activation

Les changements sont immédiats, avec version :

`association sélectionnable = langue active ET association active`

Désactiver la langue masque ses associations pour les nouvelles sélections sans réécrire leurs états propres. Réactiver la langue ne réactive pas les associations désactivées individuellement ; réactiver une association ne réactive pas la langue. Les régions n’ont pas d’activation dans cette tranche.

Aucune suppression physique. Les références restent lisibles ; une désactivation ne remplace ni ne supprime les références existantes. La future API d’auditions devra vérifier l’état effectif pour une création ou un changement d’association. La politique applicable aux autres modifications d’une audition historique reste à préciser.

## Conservation et contrat

V9 a créé le référentiel initial ; V10, déjà livrée par la PR #39, a renommé la table en `auditions.language_variant` et ajouté `language_base` et `geographic_region`. Ce schéma est commun aux futures auditions et compétences. Les 86 UUID initiaux, codes, provenance, versions et données personnalisées ont été conservés.

La révision UX ne modifie aucune migration V1–V10 et ne supprime aucune colonne ni traduction historique. Les lectures composent les libellés depuis les références par jointure ; elles ne dépendent plus des anciens libellés d’association.

L’API historique `/api/languages` reste la ressource des associations, mais son contrat d’écriture est simplifié : POST avec références uniquement et retrait du PUT de libellés libres. API et frontend doivent être reconstruits ensemble. Voir le [contrat HTTP](../api/languages.md) et le [guide Angular](../frontend/languages.md).

## Futurs usages

La future audition conservera l’UUID de l’association, et non deux références indépendantes pouvant former une combinaison inexistante. La future association interprète–association linguistique portera le niveau de compétence ; ce niveau n’appartient ni à la langue ni à la région.

Les directions d’interprétation vers FR/DE/IT seront explicites. Le partage d’une langue ne prouve ni la maîtrise de toutes ses variantes ni un niveau de compétence. Les métadonnées historiques IANA ne remplacent pas cette déclaration.

## Sources techniques de la migration déjà livrée

Documentation PostgreSQL **18**, sections [modification des tables](https://www.postgresql.org/docs/18/ddl-alter.html) et [contraintes](https://www.postgresql.org/docs/18/ddl-constraints.html), consultées le 2 décembre 2026 pour V10 : renommage et ajout de colonnes pour conserver les données ; clés étrangères pour les liens. La simplification UX n’ajoute aucune nouvelle migration.
