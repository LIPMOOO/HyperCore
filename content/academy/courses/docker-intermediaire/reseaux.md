# Les réseaux Docker

## Les pilotes

| Pilote | Comportement | Usage |
| --- | --- | --- |
| **bridge** | Réseau privé sur l'hôte, NAT vers l'extérieur | Le choix par défaut |
| **host** | Le conteneur partage la pile réseau de l'hôte | Performance, outils réseau |
| **none** | Aucun réseau | Traitements isolés |
| **macvlan** / **ipvlan** | Le conteneur reçoit une adresse du réseau physique | Équipements qui doivent apparaître sur le LAN |
| **overlay** | Réseau qui s'étend sur plusieurs hôtes | Swarm, clusters |

## Le pont par défaut et les ponts utilisateur

Sur le réseau `bridge` par défaut, les conteneurs ne se connaissent que par leurs **adresses IP**. Sur un réseau **créé par l'utilisateur**, Docker fournit un **DNS interne** : chaque conteneur est joignable par son **nom**.

```bash
docker network create appli
docker run -d --name db  --network appli -e POSTGRES_PASSWORD=secret postgres:16
docker run -d --name api --network appli -e DATABASE_HOST=db -p 8000:8000 mon-api:1.0
```

L'API joint la base avec le nom d'hôte `db`. La base, elle, n'est **pas publiée** sur l'hôte : elle n'est accessible qu'aux conteneurs du réseau `appli`.

> [!TIP]
> Ne publiez (`-p`) que les services qui doivent être joints depuis l'extérieur, en général le proxy inverse ou le front web. Le reste communique par les réseaux internes.

## Inspecter et dépanner

```bash
docker network ls
docker network inspect appli
docker network connect appli outil       # brancher un conteneur existant
docker network disconnect appli outil
docker run --rm -it --network appli nicolaka/netshoot   # boîte à outils : dig, curl, tcpdump…
```

## Isoler les couches d'une application

```text
            Internet
               │ 443
        ┌──────┴──────┐
        │    proxy    │   réseaux : front
        └──────┬──────┘
         front │
        ┌──────┴──────┐
        │     api     │   réseaux : front, back
        └──────┬──────┘
          back │
        ┌──────┴──────┐
        │     db      │   réseaux : back (internal)
        └─────────────┘
```

```bash
docker network create front
docker network create --internal back     # aucun accès à Internet
```

## Le réseau host et macvlan

```bash
docker run --rm --network host nicolaka/netshoot ss -tlnp    # voit les ports de l'hôte

docker network create -d macvlan --subnet 192.168.1.0/24 --gateway 192.168.1.1 -o parent=eth0 lan
docker run -d --network lan --ip 192.168.1.240 --name pihole pihole/pihole
```

> [!NOTE]
> Avec macvlan, l'hôte ne peut pas joindre directement ses propres conteneurs. C'est une limite du pilote, que l'on contourne avec une interface macvlan supplémentaire sur l'hôte.

> [!EXERCISE]
> Deux conteneurs lancés sans option `--network` n'arrivent pas à se joindre par leur nom. Pourquoi ? Comment corriger ?

> [!SOLUTION]
> Ils sont sur le pont par défaut, qui n'offre pas de résolution DNS des noms. Créez un réseau (`docker network create app`) et connectez-les : `docker network connect app conteneur1`, puis la même chose pour `conteneur2`.
