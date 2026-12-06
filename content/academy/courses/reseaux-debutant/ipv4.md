# L'adressage IPv4

Une adresse IPv4 fait **32 bits**, écrits en 4 octets décimaux : `192.168.1.20`.

## Adresse et masque

Le **masque** sépare la partie **réseau** de la partie **hôte** :

```text
Adresse : 192.168.1.20    11000000.10101000.00000001.00010100
Masque  : 255.255.255.0   11111111.11111111.11111111.00000000
Réseau  : 192.168.1.0     (on garde les bits où le masque vaut 1)
```

La notation **CIDR** compte les bits à 1 du masque : `255.255.255.0` s'écrit `/24`.

| CIDR | Masque | Adresses | Hôtes utilisables |
| --- | --- | --- | --- |
| /30 | 255.255.255.252 | 4 | 2 |
| /29 | 255.255.255.248 | 8 | 6 |
| /28 | 255.255.255.240 | 16 | 14 |
| /27 | 255.255.255.224 | 32 | 30 |
| /26 | 255.255.255.192 | 64 | 62 |
| /25 | 255.255.255.128 | 128 | 126 |
| /24 | 255.255.255.0 | 256 | 254 |
| /16 | 255.255.0.0 | 65 536 | 65 534 |

Dans chaque réseau, deux adresses sont réservées : la **première** (adresse du réseau) et la **dernière** (diffusion, ou *broadcast*). D'où la formule : hôtes = 2^(32 − préfixe) − 2.

## Les adresses particulières

| Plage | Usage |
| --- | --- |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | **Privées** (RFC 1918), non routées sur Internet |
| `127.0.0.0/8` | Boucle locale (`127.0.0.1` = la machine elle-même) |
| `169.254.0.0/16` | APIPA : adresse automatique quand aucun DHCP ne répond |
| `100.64.0.0/10` | CGNAT des fournisseurs d'accès |
| `224.0.0.0/4` | Multidiffusion (*multicast*) |

## La passerelle par défaut

Pour joindre une adresse **hors de son réseau**, une machine envoie le paquet à sa **passerelle**, le routeur. Elle compare l'adresse de destination à son propre réseau grâce au masque :

```text
Moi : 192.168.1.20/24   →  mon réseau : 192.168.1.0
Destination 192.168.1.50  → même réseau  → envoi direct (ARP)
Destination 8.8.8.8       → autre réseau → envoi à la passerelle 192.168.1.1
```

## ARP : de l'IP à l'adresse MAC

Sur le réseau local, on livre les trames grâce à l'adresse **MAC**. Le protocole **ARP** demande en diffusion « Qui a 192.168.1.50 ? », et la machine concernée répond avec sa MAC.

```bash
ip neigh          # Linux : table ARP
arp -a            # Windows
```

## La configuration d'une machine

Il faut quatre informations : **adresse**, **masque**, **passerelle** et **serveurs DNS**. Elles sont attribuées par **DHCP** ou fixées à la main pour les serveurs et les équipements réseau.

> [!EXERCISE]
> Une machine a l'adresse `172.16.45.130/26`. Donnez l'adresse du réseau, la diffusion et la plage d'hôtes.

> [!SOLUTION]
> Un /26 forme des blocs de 64 adresses : 0, 64, 128, 192. 130 tombe dans le bloc 128.
> Réseau `172.16.45.128`, diffusion `172.16.45.191`, hôtes de `172.16.45.129` à `172.16.45.190`.
