# Le découpage en sous-réseaux

Découper un réseau sert à **séparer** les usages (postes, serveurs, Wi-Fi invités), à **limiter** les diffusions et à **appliquer** des règles de filtrage entre les zones.

## La méthode du nombre magique

1. Repérez l'**octet intéressant** : celui où le masque n'est ni 255 ni 0.
2. **Nombre magique** = 256 − valeur du masque dans cet octet.
3. Les réseaux commencent aux multiples du nombre magique.

```text
Adresse 10.1.37.200/21 → masque 255.255.248.0
Octet intéressant : le 3e (248)  →  nombre magique = 256 − 248 = 8
Multiples de 8 : 0, 8, 16, 24, 32, 40…  37 est entre 32 et 40
Réseau     : 10.1.32.0
Diffusion  : 10.1.39.255
Hôtes      : 10.1.32.1 → 10.1.39.254  (2046 hôtes)
```

## Découper un bloc en parts égales

Pour diviser `192.168.10.0/24` en 4 sous-réseaux, on emprunte 2 bits (2² = 4) : `/26`.

| Sous-réseau | Plage d'hôtes | Diffusion |
| --- | --- | --- |
| 192.168.10.0/26 | .1 → .62 | .63 |
| 192.168.10.64/26 | .65 → .126 | .127 |
| 192.168.10.128/26 | .129 → .190 | .191 |
| 192.168.10.192/26 | .193 → .254 | .255 |

## VLSM : des tailles adaptées aux besoins

Avec le **masque de longueur variable**, chaque sous-réseau reçoit la taille dont il a besoin. On commence toujours par **le plus grand** :

```text
Bloc disponible : 172.20.0.0/22 (1022 hôtes)

Postes   (400 hôtes) → /23 (510)  → 172.20.0.0/23    .0.1   → .1.254
Wi-Fi    (200 hôtes) → /24 (254)  → 172.20.2.0/24    .2.1   → .2.254
Serveurs  (50 hôtes) → /26 (62)   → 172.20.3.0/26    .3.1   → .3.62
Gestion   (20 hôtes) → /27 (30)   → 172.20.3.64/27   .3.65  → .3.94
Lien WAN   (2 hôtes) → /30 (2)    → 172.20.3.96/30   .3.97  → .3.98
```

> [!TIP]
> Gardez de la marge : un plan d'adressage vit des années. Réservez aussi une convention, par exemple `.1` pour la passerelle et `.2` à `.9` pour l'infrastructure.

## Agréger des routes

Plusieurs réseaux contigus peuvent être annoncés en **une seule route** :

```text
10.4.0.0/24, 10.4.1.0/24, 10.4.2.0/24, 10.4.3.0/24  →  10.4.0.0/22
```

## IPv6 en bref

Les adresses font 128 bits, notées en hexadécimal : `2001:db8:12:34::10/64`. Les sous-réseaux font **toujours /64**. Un site reçoit généralement un /48 ou un /56, de quoi créer des milliers de sous-réseaux. La diffusion disparaît et le NAT devient inutile. On a `::1` pour la boucle locale et `fe80::/10` pour les adresses de lien local.

> [!EXERCISE]
> À partir de `10.10.0.0/24`, prévoyez un réseau de 100 hôtes, un réseau de 50 hôtes et trois liens point à point.

> [!SOLUTION]
> Du plus grand au plus petit :
> - 100 hôtes → `/25` (126 hôtes) : `10.10.0.0/25`, hôtes .1 → .126
> - 50 hôtes → `/26` (62 hôtes) : `10.10.0.128/26`, hôtes .129 → .190
> - liens → `/30` (2 hôtes) : `10.10.0.192/30`, `10.10.0.196/30`, `10.10.0.200/30`
>
> Il reste `10.10.0.204` → `.255` pour plus tard.
