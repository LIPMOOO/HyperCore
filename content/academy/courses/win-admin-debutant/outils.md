# Les outils d'administration

Windows propose plusieurs familles d'outils. Les connaître évite de chercher une option au mauvais endroit.

## Paramètres et Panneau de configuration

- **Paramètres** (`Win + I`) : l'interface moderne, pensée pour l'utilisateur final. Elle couvre le réseau, les comptes, les mises à jour et les applications.
- **Panneau de configuration** (`control`) : l'interface historique. Certaines options n'existent encore que là, par exemple les options d'alimentation avancées ou les anciens assistants réseau.

> [!TIP]
> Tapez directement le nom d'un outil dans le menu Démarrer. Les raccourcis `.msc` et `.cpl` ci-dessous sont encore plus rapides avec `Win + R`.

## La console MMC et ses composants

La **Microsoft Management Console** (MMC) héberge des *composants logiciels enfichables* (snap-ins). Chacun gère un domaine précis :

| Raccourci | Outil | Usage |
| --- | --- | --- |
| `compmgmt.msc` | Gestion de l'ordinateur | Regroupe la plupart des outils ci-dessous |
| `lusrmgr.msc` | Utilisateurs et groupes locaux | Comptes locaux (absent des éditions Famille) |
| `services.msc` | Services | Démarrage, arrêt, type de démarrage |
| `diskmgmt.msc` | Gestion des disques | Partitions, volumes, lettres de lecteur |
| `eventvwr.msc` | Observateur d'événements | Journaux système, application, sécurité |
| `taskschd.msc` | Planificateur de tâches | Tâches automatiques |
| `devmgmt.msc` | Gestionnaire de périphériques | Pilotes et matériel |
| `gpedit.msc` | Stratégie de groupe locale | Règles de configuration (éditions Pro et plus) |

Vous pouvez créer votre propre console : lancez `mmc`, puis **Fichier › Ajouter/Supprimer un composant logiciel enfichable**, et enregistrez-la en `.msc`.

## Gestionnaire des tâches et Moniteur de ressources

Le **Gestionnaire des tâches** (`Ctrl + Maj + Échap`) montre les processus, les performances, les applications au démarrage et les services. Le **Moniteur de ressources** (`resmon`) va plus loin : quel processus utilise tel fichier, tel port réseau ou tel disque.

> [!NOTE]
> Pour trouver le programme qui verrouille un fichier, ouvrez `resmon`, onglet **Processeur**, et cherchez le nom du fichier dans **Handles associés**.

## Les consoles en ligne de commande

- **Invite de commandes** (`cmd`) : les commandes historiques (`ipconfig`, `net`, `sc`, `diskpart`…).
- **PowerShell** : le shell d'administration moderne, orienté objets. C'est l'outil de référence pour automatiser.
- **Terminal Windows** : l'application qui héberge ces shells dans des onglets.

Beaucoup d'actions demandent des **droits d'administrateur**. Faites un clic droit sur l'outil, puis **Exécuter en tant qu'administrateur**.

> [!EXERCISE]
> Créez une console MMC personnelle qui contient **Services**, **Observateur d'événements** et **Gestion des disques**. Enregistrez-la sur le Bureau sous le nom `Admin.msc`.

> [!SOLUTION]
> `Win + R` › `mmc` › **Fichier › Ajouter/Supprimer un composant logiciel enfichable** › ajoutez les trois composants pour l'**ordinateur local** › **OK** › **Fichier › Enregistrer sous** › `Admin.msc`.
