# Conteneurs et machines virtuelles

## Le problème que résolvent les conteneurs

« Ça marche sur ma machine… » Une application dépend d'une version précise d'un langage, de bibliothèques et de fichiers de configuration. Un **conteneur** embarque l'application **et** tout ce dont elle a besoin, puis s'exécute de la même façon partout.

## Machine virtuelle ou conteneur ?

```text
   Machine virtuelle                    Conteneur
┌─────────┐ ┌─────────┐          ┌───────┐ ┌───────┐ ┌───────┐
│  App A  │ │  App B  │          │ App A │ │ App B │ │ App C │
│ Biblios │ │ Biblios │          │Biblios│ │Biblios│ │Biblios│
│ OS invité│ │OS invité│          └───────┘ └───────┘ └───────┘
└─────────┘ └─────────┘          ┌───────────────────────────┐
┌───────────────────────┐        │      Moteur de conteneurs  │
│      Hyperviseur      │        ├───────────────────────────┤
├───────────────────────┤        │   Système hôte (noyau)     │
│       Matériel        │        │         Matériel           │
└───────────────────────┘        └───────────────────────────┘
```

| | Machine virtuelle | Conteneur |
| --- | --- | --- |
| Isolation | Forte : noyau séparé | Processus isolés, **noyau partagé** |
| Démarrage | Dizaines de secondes | Moins d'une seconde |
| Taille | Plusieurs Go | Quelques Mo à quelques centaines de Mo |
| Système | N'importe lequel | Celui du noyau hôte (Linux sur Linux) |
| Usage typique | Serveurs complets, AD, Windows | Applications, microservices, outils |

> [!NOTE]
> Les deux se complètent : on fait très souvent tourner Docker **dans** une VM. C'est ce que fait Docker Desktop sous Windows, avec WSL 2, et c'est ce que vous ferez dans le lab.

## Comment ça marche sous le capot

Un conteneur n'est qu'un **processus Linux** auquel le noyau applique :

- des **namespaces** : le conteneur a sa propre vue des processus (PID), du réseau, des points de montage et du nom d'hôte ;
- des **cgroups** : des limites de CPU, de mémoire et d'entrées-sorties ;
- un **système de fichiers en couches** (OverlayFS), construit à partir d'une image.

## Le vocabulaire

| Terme | Définition |
| --- | --- |
| **Image** | Un modèle en lecture seule : système de fichiers et métadonnées (`nginx:1.27`) |
| **Conteneur** | Une instance en cours d'exécution d'une image, avec une couche inscriptible |
| **Registre** | Un serveur qui stocke des images (Docker Hub, GHCR, registre privé) |
| **Tag** | La version d'une image (`:alpine`, `:1.27`, `:latest`) |
| **Volume** | Un stockage persistant, indépendant du cycle de vie du conteneur |

> [!WARNING]
> Un conteneur est **éphémère** : tout ce qui est écrit dans sa couche inscriptible disparaît quand il est supprimé. Les données à conserver vont dans des **volumes**.

> [!EXERCISE]
> Vous devez héberger un contrôleur de domaine Active Directory et un petit wiki interne. Lequel mettez-vous en conteneur ?

> [!SOLUTION]
> Le **wiki**, une application web avec ses dépendances : c'est un candidat idéal. Le **contrôleur de domaine** est un serveur Windows complet, avec son propre noyau et des services système : il va dans une **VM**.
