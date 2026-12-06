# Operations and orchestration

## A reverse proxy in front of the services

A **reverse proxy** (Caddy, Traefik, nginx) receives all HTTP(S) traffic, manages **TLS certificates** and routes to the containers.

```text
# Caddyfile: automatic HTTPS with Let's Encrypt
inventory.example.com {
    reverse_proxy api:8000
}
grafana.example.com {
    reverse_proxy grafana:3000
}
```

## Logs

```bash
docker logs --since 1h --tail 200 api
```

Cap the size of the logs, otherwise they end up filling the disk. In `/etc/docker/daemon.json`:

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

To centralize them: the `syslog`, `journald` and `gelf` drivers, or an agent (Promtail, Fluent Bit) that reads the files.

## Monitoring

- `docker stats` for a quick look.
- **cAdvisor** and **node-exporter**, then **Prometheus** and **Grafana**: per-container and per-host metrics, dashboards and alerts.
- **Uptime Kuma** for URL availability.
- Image `HEALTHCHECK`s report a `healthy` or `unhealthy` status in `docker ps`.

## Updating without surprises

1. Pin image versions in `compose.yaml`.
2. Test the new version in a staging environment (a lab VM is enough).
3. `docker compose pull` then `docker compose up -d`: only the changed services are recreated.
4. Keep the previous version at hand to roll back quickly.

> [!WARNING]
> Automatic update tools (Watchtower…) are handy for a homelab, but risky in production. A new major version of a database can require a manual migration.

## Backups

What to back up: the **volumes** (with a logical export for databases), the **compose.yaml**, **.env** and **secrets** files, and mounted configurations. The containers themselves are recreated from the images.

## When should you move to orchestration?

| Tool | For whom | Strengths |
| --- | --- | --- |
| **Compose** | A single host | Simple, readable, enough for many cases |
| **Swarm** | A few hosts | Built into Docker, reuses the Compose syntax (`docker stack deploy`) |
| **Kubernetes** | Large-scale production | Self-healing, scaling, huge ecosystem, but complex |
| **k3s / microk8s** | Homelab, edge | Lightweight Kubernetes, ideal for learning on VMs |

> [!TIP]
> To discover Kubernetes, create three small VMs in HYPERCORE Studio, install **k3s** (`curl -sfL https://get.k3s.io | sh -`) and deploy this course's stack on it.

> [!EXERCISE]
> Your Docker host's disk is full. Which commands do you run to find and free space without losing data?

> [!SOLUTION]
> `docker system df -v` shows what takes up the space. `docker image prune -a` removes unused images, `docker builder prune` the build cache. Check the size of the logs (`/var/lib/docker/containers/*/*-json.log`) and set up rotation. Only use `docker volume prune` after checking the list of volumes involved.
