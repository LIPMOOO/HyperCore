# Docker networks

## Drivers

| Driver | Behavior | Use |
| --- | --- | --- |
| **bridge** | Private network on the host, NAT to the outside | The default choice |
| **host** | The container shares the host's network stack | Performance, network tools |
| **none** | No network | Isolated jobs |
| **macvlan** / **ipvlan** | The container gets an address on the physical network | Devices that must appear on the LAN |
| **overlay** | A network spanning several hosts | Swarm, clusters |

## The default bridge and user-defined bridges

On the default `bridge` network, containers only know each other by **IP address**. On a **user-defined** network, Docker provides an **internal DNS**: each container is reachable by its **name**.

```bash
docker network create app
docker run -d --name db  --network app -e POSTGRES_PASSWORD=secret postgres:16
docker run -d --name api --network app -e DATABASE_HOST=db -p 8000:8000 my-api:1.0
```

The API reaches the database with the host name `db`. The database itself is **not published** on the host: only containers on the `app` network can reach it.

> [!TIP]
> Only publish (`-p`) the services that must be reached from outside, usually the reverse proxy or the web front end. Everything else talks over internal networks.

## Inspecting and troubleshooting

```bash
docker network ls
docker network inspect app
docker network connect app tool          # attach an existing container
docker network disconnect app tool
docker run --rm -it --network app nicolaka/netshoot   # toolbox: dig, curl, tcpdump…
```

## Isolating an application's tiers

```text
            Internet
               │ 443
        ┌──────┴──────┐
        │    proxy    │   networks: front
        └──────┬──────┘
         front │
        ┌──────┴──────┐
        │     api     │   networks: front, back
        └──────┬──────┘
          back │
        ┌──────┴──────┐
        │     db      │   networks: back (internal)
        └─────────────┘
```

```bash
docker network create front
docker network create --internal back     # no Internet access
```

## The host network and macvlan

```bash
docker run --rm --network host nicolaka/netshoot ss -tlnp    # sees the host's ports

docker network create -d macvlan --subnet 192.168.1.0/24 --gateway 192.168.1.1 -o parent=eth0 lan
docker run -d --network lan --ip 192.168.1.240 --name pihole pihole/pihole
```

> [!NOTE]
> With macvlan, the host cannot reach its own containers directly. This is a limitation of the driver, worked around with an extra macvlan interface on the host.

> [!EXERCISE]
> Two containers started without a `--network` option cannot reach each other by name. Why? How do you fix it?

> [!SOLUTION]
> They are on the default bridge, which offers no DNS name resolution. Create a network (`docker network create app`) and connect them: `docker network connect app container1`, then the same for `container2`.
