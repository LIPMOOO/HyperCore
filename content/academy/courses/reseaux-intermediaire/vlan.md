# Commutation et VLAN

## Comment un commutateur apprend

Un **switch** lit l'adresse MAC **source** de chaque trame et la note dans sa **table MAC** (port ↔ MAC). Il envoie ensuite chaque trame uniquement vers le port de la MAC de destination. Si la destination est inconnue, ou si la trame est une diffusion, il l'envoie sur **tous** les ports.

```text
show mac address-table        (Cisco)
bridge fdb show               (Linux)
```

## Pourquoi des VLAN ?

Un **VLAN** (*Virtual LAN*) découpe un switch physique en plusieurs réseaux logiques **isolés** :

- chaque VLAN a son propre **domaine de diffusion** ;
- on sépare les usages (postes, téléphonie, serveurs, invités, administration) sans multiplier le matériel ;
- deux VLAN ne communiquent **qu'au travers d'un routeur**, et donc d'un éventuel pare-feu.

| VLAN | Nom | Réseau |
| --- | --- | --- |
| 10 | POSTES | 10.0.10.0/24 |
| 20 | SERVEURS | 10.0.20.0/24 |
| 30 | VOIX | 10.0.30.0/24 |
| 99 | ADMIN | 10.0.99.0/24 |
| 100 | INVITES | 192.168.100.0/24 |

## Ports d'accès et ports trunk

- **Accès** (*access*) : le port appartient à **un** VLAN. On y branche les postes et les imprimantes. Les trames y circulent sans étiquette.
- **Trunk** (802.1Q) : le port transporte **plusieurs** VLAN, chaque trame portant une **étiquette** de 4 octets avec le numéro de VLAN. On l'utilise entre deux switchs, ou vers un routeur ou un hyperviseur.

```text
interface Gi0/5
 switchport mode access
 switchport access vlan 10
!
interface Gi0/24
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,99
 switchport trunk native vlan 999
```

> [!WARNING]
> Le **VLAN natif** circule sans étiquette sur un trunk. Laissez-le sur un VLAN inutilisé (ici 999) pour éviter les attaques par double étiquetage (*VLAN hopping*).

## Le routage inter-VLAN

Deux méthodes :

1. **Router on a stick** : un routeur ou un pare-feu relié en trunk, avec une sous-interface par VLAN (`eth0.10`, `eth0.20`).
2. **Switch de niveau 3** : une interface virtuelle (SVI) par VLAN, et le routage fait par le switch lui-même. C'est bien plus performant.

Sous Linux :

```bash
sudo ip link add link eth0 name eth0.10 type vlan id 10
sudo ip addr add 10.0.10.1/24 dev eth0.10
sudo ip link set eth0.10 up
```

## Les VLAN et la virtualisation

Les hyperviseurs gèrent les VLAN :

- **Proxmox** : un pont Linux *VLAN aware*, puis un *VLAN Tag* sur la carte réseau de chaque VM ;
- **VMware Workstation** : des réseaux virtuels (VMnet) séparés, à défaut de vrais VLAN ;
- **VirtualBox** : des « réseaux internes » nommés, pour isoler les VM d'un lab.

## Le Spanning Tree (STP)

Les boucles entre switchs provoquent des **tempêtes de diffusion**, qui paralysent tout le réseau en quelques secondes. Le **STP** (802.1D, puis RSTP 802.1w) bloque automatiquement les liens redondants et les réactive si un lien tombe.

> [!TIP]
> Activez **BPDU Guard** sur les ports d'accès : un switch domestique branché par un utilisateur ne pourra pas perturber la topologie.

> [!EXERCISE]
> Une VM Proxmox doit être dans le VLAN 20. Le port du switch qui relie l'hôte Proxmox doit-il être en mode accès ou trunk ?

> [!SOLUTION]
> En **trunk**, autorisant au moins le VLAN 20, car l'hôte héberge des VM de plusieurs VLAN. Côté Proxmox, utilisez un pont *VLAN aware* avec le tag 20 sur la carte de la VM.
