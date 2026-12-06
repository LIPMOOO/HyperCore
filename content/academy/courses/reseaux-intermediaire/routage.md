# Le routage

Un **routeur** relie des réseaux différents. Pour chaque paquet, il consulte sa **table de routage** et choisit la route la **plus spécifique**, c'est-à-dire le préfixe le plus long.

## Lire une table de routage

```bash
$ ip route
default via 192.168.1.1 dev eth0 proto dhcp metric 100
10.50.0.0/16 via 10.99.0.254 dev lab0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.20
```

```powershell
Get-NetRoute -AddressFamily IPv4 | Sort-Object DestinationPrefix
route print
```

Pour joindre `10.50.3.7`, la route `10.50.0.0/16` (16 bits) l'emporte sur `default` (`0.0.0.0/0`, 0 bit).

## Les routes statiques

```bash
sudo ip route add 10.50.0.0/16 via 10.99.0.254            # temporaire
# Persistant (Debian, /etc/network/interfaces) : up ip route add 10.50.0.0/16 via 10.99.0.254
```

```powershell
New-NetRoute -DestinationPrefix 10.50.0.0/16 -NextHop 10.99.0.254 -InterfaceAlias "Ethernet"
route -p add 10.50.0.0 mask 255.255.0.0 10.99.0.254     # -p = persistant
```

> [!TIP]
> Les routes statiques conviennent aux petits réseaux. Au-delà de quelques routeurs, elles deviennent difficiles à maintenir : passez au routage dynamique.

## Le routage dynamique

Les routeurs s'échangent leurs routes automatiquement et s'adaptent aux pannes.

| Protocole | Type | Métrique | Usage |
| --- | --- | --- | --- |
| **RIP** | Vecteur de distance | Nombre de sauts (max 15) | Historique, pédagogique |
| **OSPF** | État de liens | Coût, selon le débit | Réseaux d'entreprise |
| **BGP** | Vecteur de chemins | Attributs, politiques | Internet, fournisseurs d'accès, multisite |

Avec **OSPF**, chaque routeur connaît la carte complète de sa zone et calcule les meilleurs chemins avec l'algorithme de Dijkstra. La zone 0 (*backbone*) relie toutes les autres.

```text
router ospf 1
 network 10.0.10.0 0.0.0.255 area 0
 network 10.0.20.0 0.0.0.255 area 0
```

Sous Linux, **FRRouting** fournit OSPF et BGP.

## La distance administrative

Quand plusieurs protocoles proposent une route vers le même réseau, le routeur préfère la source la plus fiable :

| Source | Distance (Cisco) |
| --- | --- |
| Directement connecté | 0 |
| Statique | 1 |
| OSPF | 110 |
| RIP | 120 |

## Le NAT

Les adresses privées ne sont pas routées sur Internet. Le routeur de sortie fait du **NAT/PAT** : il remplace l'adresse source privée par son adresse publique et note la correspondance des ports.

```bash
sudo nft add table ip nat
sudo nft add chain ip nat postrouting '{ type nat hook postrouting priority 100; }'
sudo nft add rule ip nat postrouting oifname "eth0" masquerade
```

> [!EXERCISE]
> Un routeur possède `10.0.0.0/8 via R1`, `10.20.0.0/16 via R2` et `10.20.30.0/24 via R3`. Par où partent les paquets vers `10.20.30.40`, `10.20.99.1` et `10.99.0.1` ?

> [!SOLUTION]
> `10.20.30.40` → R3 (/24). `10.20.99.1` → R2 (/16). `10.99.0.1` → R1 (/8). La route la plus spécifique gagne toujours.
