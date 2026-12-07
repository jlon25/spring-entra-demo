# Présentation commune des listes

## Périmètre

Les listes des types d’audition, lieux d’audition et référentiels linguistiques partagent une présentation commune. Une présentation homogène ne crée pas de droit ni de nouvelle opération backend. Les traductions d’interface sont disponibles en FR/DE/IT.

## Barre d’outils

Sur écran large : **Afficher — liste déroulante — Nouveau**, alignés sur une même ligne, avec un espacement commun défini dans les styles partagés. Le bouton de création affiche toujours **Nouveau** en français (**Neu**, **Nuovo**), le titre de la page et celui de la modale précisant l’objet.

Sur petit écran, les éléments reviennent à la ligne avec le même espacement et dans le même ordre ; aucune largeur forcée ne doit créer de défilement de toute la page. Le filtre reste associé à son label et conserve ses états de chargement et de blocage.

Les filtres conservent leurs capacités : actifs/inactifs pour types et lieux ; actifs/inactifs/tous pour langues et associations. Les régions n’ont pas d’activation ni de filtre d’état artificiel. La création reste réservée au scope d’écriture correspondant.

## Colonnes et présentation mobile

Pour les associations, les colonnes desktop sont **Libellé**, **Langue de base**, **Région géographique** et **Actions**. Le libellé composé est conservé ; les références ne sont plus empilées sous ce libellé.

Les types gardent leurs colonnes de durée, pause et défenseur. Les lieux séparent les programmations et les actions. Aucune liste ne comporte de colonne État : les filtres et les actions indiquent le contexte, tandis que la consultation Afficher conserve le détail des états.

Sur mobile, le libellé et les actions sont prioritaires ; les informations masquées dans la vue résumée restent consultables par **Afficher**, y compris en lecture seule. En-têtes et cellules correspondantes sont masqués ensemble. Les textes longs se coupent sans être supprimés.

## Actions de ligne

| Libellé FR | Icône | Usage |
| --- | --- | --- |
| Afficher | Œil | Détails en lecture seule. |
| Modifier | Crayon | Formulaire autorisé ; pour une association, modification des références uniquement. |
| Supprimer | Poubelle | Seulement les types d’audition, avec confirmation et version. |
| Activer | Triangle de lecture | Activer l’entrée concernée selon les règles de son référentiel. |
| Désactiver | Deux barres de pause | Désactiver l’entrée concernée selon les règles de son référentiel. |

Les boutons sont compacts, à contour, avec icône et texte sur desktop, alignés et espacés de façon cohérente. La suppression est distinguée en rouge ; les autres actions reprennent le style léger des types d’audition. Une couleur seule n’exprime jamais une action.

Sur mobile, les boutons peuvent afficher uniquement leur icône, avec un nom accessible comprenant l’action et l’élément concerné. Les SVG décoratifs sont ignorés des lecteurs d’écran. Les cibles tactiles restent d’au moins 44 × 44 pixels CSS et le focus demeure visible.

Les langues, régions, associations et lieux n’acquièrent aucun bouton Supprimer. Les droits d’écriture conditionnent les mutations ; Afficher reste disponible aux lecteurs autorisés. Fermer une consultation n’écrit rien et restitue le focus.

### États et lieux datés

Le bouton de statut suit l’état propre de la ligne. Les détails Afficher expliquent l’indisponibilité d’une association dont la langue est inactive. Réactiver l’association ne force pas le parent.

Un lieu affiche une action principale selon son état courant. Sa modale permet de choisir l’état à appliquer à une date, afin de programmer une fermeture puis une réouverture sans attendre la fermeture effective. Les règles Europe/Zurich, dates inclusives, contrôle de version et chronologie restent inchangées.

## Consultation dans des champs en lecture seule

Toutes les vues **Afficher** utilisent une présentation de formulaire : un libellé explicite au-dessus de chaque valeur, dans un champ encadré partageant la police, les couleurs et les espacements de l’application. Cette convention s’applique aux types, lieux, associations linguistiques, langues et régions.

Les champs de consultation sont réellement `readonly`, et non `disabled` : les valeurs restent lisibles, focalisables et copiables. Un texte long peut utiliser un champ multiligne en lecture seule avec le même style. Les informations sont conservées intégralement, sans provoquer de débordement global de la page.

Les booléens, états, références et dates sont présentés comme du texte traduit ou comme les valeurs déjà exposées ; aucun select ni checkbox éditable n’est introduit dans la consultation. Les changements datés d’un lieu restent tous visibles, groupés avec leur date et leur état. Les régions ne reçoivent pas d’état artificiel.

Aucun bouton Enregistrer ni nouvelle autorisation d’écriture. Fermer, Échap ou une navigation dans les champs ne provoquent aucune mutation. Le focus initial est placé sur le titre pour commencer la lecture en haut, même lorsque le contenu est long. Tab/Maj+Tab incluent les champs en lecture seule et restent dans la modale ; Maj+Tab depuis le titre permet aussi de rejoindre Fermer. La fermeture restitue le focus au bouton Afficher déclencheur.

Vérifier les valeurs, les associations label/champ, le caractère readonly et enabled, les textes longs et l’accès à Fermer sur petit écran. Les tests qui interdisaient toute présence d’input dans les détails doivent désormais contrôler l’absence d’édition et d’écriture, plutôt que l’absence de champs.

## Onglets

Les onglets linguistiques adoptent une présentation neutre avec indicateur souligné de l’onglet actif, plutôt que des boutons d’action bleus. Ils restent distincts du bouton Nouveau.

Le composant respecte les relations tablist/tab/tabpanel, les noms accessibles et la sélection annoncée. Une seule tabulation entre dans le groupe ; les flèches, Début/Fin déplacent le focus, Entrée/Espace sélectionnent l’onglet. L’activation manuelle évite de déclencher des chargements à chaque déplacement du focus.

Les libellés restent lisibles sur petit écran ; si un défilement local des onglets est nécessaire, il reste utilisable au clavier et n’entraîne pas de débordement global. Les changements d’onglet sont bloqués lorsqu’une modale ou une opération incompatible est ouverte.

## Vérification

Vérifier les trois pages en FR/DE/IT à 320, 390, 768, 1024, 1440 et 1920 pixels CSS : alignement de la barre desktop, reflow mobile, noms des actions, icônes, cibles tactiles et absence de chevauchement. Utiliser des libellés longs, y compris sans espaces.

Tester Afficher avec lecture seule, absence d’écriture à la fermeture, retour du focus, navigation des onglets au clavier et conservation des scénarios de conflit. Vérifier aussi la programmation d’un cycle futur de lieu.

La famille de police reste celle des styles globaux et les contrôles natifs en héritent. Les composants réutilisent les styles/icônes communs ; aucune bibliothèque graphique n’est ajoutée pour reproduire cette présentation. Les preuves réellement exécutées et leurs limites figurent dans la PR/CI ; une émulation de viewport ne prouve pas tous les appareils ni le zoom réel.


## Mise en œuvre et source consultée

La barre utilise les styles partagés `.list-toolbar` et les actions `.row-actions` ; les colonnes secondaires réemploient `.detail-column`. Les icônes répétées sont fournies par un petit composant Angular standalone, sans dépendance supplémentaire. Les styles locaux ne doivent pas recréer un rendu divergent.

Source consultée par le spécialiste Angular pour les onglets : [WAI-ARIA Authoring Practices, Tabs Pattern](https://github.com/w3c/aria-practices/blob/main/content/patterns/tabs/tabs-pattern.html), sections Keyboard Interaction et Roles/States. L’activation manuelle est retenue parce que les panneaux chargent leurs données de manière asynchrone ; la seule navigation du focus ne doit pas multiplier les requêtes.
