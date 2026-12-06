# Exploitation et orchestration

## Un proxy inverse devant les services

Un **proxy inverse** (Caddy, Traefik, nginx) reçoit tout le trafic HTTP(S), gère les **certificats TLS** et répartit vers les conteneurs.

```text
# Caddyfile : HTTPS automatique avec Let's Encrypt
inventaire.exemple.fr {
    reverse_proxy api:8000
}
grafana.exemple.fr {
    reverse_proxy grafana:3000
}
```

## Les journaux

```bash
docker logs --since 1h --tail 200 api
```

Limitez la taille des journaux, sinon ils finissent par remplir le disque. Dans `/etc/docker/daemon.json` :

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

Pour centraliser : les pilotes `syslog`, `journald` et `gelf`, ou un agent (Promtail, Fluent Bit) qui lit les fichiers.

## Superviser

- `docker stats` pour un coup d'œil rapide.
- **cAdvisor** et **node-exporter**, puis **Prometheus** et **Grafana** : métriques par conteneur et par hôte, tableaux de bord et alertes.
- **Uptime Kuma** pour la disponibilité des URL.
- Les `HEALTHCHECK` des images remontent l'état `healthy` ou `unhealthy` dans `docker ps`.

## Mettre à jour sans surprise

1. Fixer les versions des images dans `compose.yaml`.
2. Tester la nouvelle version sur un environnement de préproduction (une VM de lab suffit).
3. `docker compose pull` puis `docker compose up -d` : seuls les services modifiés sont recréés.
4. Garder la version précédente sous la main pour revenir en arrière rapidement.

> [!WARNING]
> Les outils de mise à jour automatique (Watchtower…) sont pratiques pour un homelab, mais risqués en production. Une nouvelle version majeure d'une base de données peut exiger une migration manuelle.

## Sauvegarder

À sauvegarder : les **volumes** (avec un export logique pour les bases), les fichiers **compose.yaml**, **.env** et **secrets**, et les configurations montées. Les conteneurs eux-mêmes se recréent à partir des images.

## Quand passer à l'orchestration ?

| Outil | Pour qui | Points forts |
| --- | --- | --- |
| **Compose** | Un seul hôte | Simple, lisible, suffisant pour beaucoup de cas |
| **Swarm** | Quelques hôtes | Intégré à Docker, reprend la syntaxe Compose (`docker stack deploy`) |
| **Kubernetes** | Production à grande échelle | Autoréparation, mise à l'échelle, écosystème immense, mais complexe |
| **k3s / microk8s** | Homelab, edge | Kubernetes léger, idéal pour apprendre sur des VM |

> [!TIP]
> Pour découvrir Kubernetes, créez trois petites VM dans HYPERCORE Studio, installez **k3s** (`curl -sfL https://get.k3s.io | sh -`) et déployez-y la pile de ce cours.

> [!EXERCISE]
> Le disque de votre hôte Docker est plein. Quelles commandes lancez-vous pour trouver et libérer de l'espace sans perdre de données ?

> [!SOLUTION]
> `docker system df -v` montre ce qui occupe l'espace. `docker image prune -a` supprime les images inutilisées, `docker builder prune` le cache de build. Vérifiez la taille des journaux (`/var/lib/docker/containers/*/*-json.log`) et configurez leur rotation. N'utilisez `docker volume prune` qu'après avoir vérifié la liste des volumes concernés.
