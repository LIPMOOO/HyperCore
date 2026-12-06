# Sécuriser images et conteneurs

## Les images : partir d'une base saine

- Utilisez des images **officielles** ou d'éditeurs vérifiés, avec une version **fixée**.
- Préférez des bases **minimales** (`-slim`, `alpine`, `distroless`) : moins de paquets, donc moins de vulnérabilités.
- **Reconstruisez** régulièrement vos images pour récupérer les correctifs de la base.
- **Scannez** les vulnérabilités :

```bash
docker scout cves monapp:1.4
trivy image --severity HIGH,CRITICAL monapp:1.4
```

## Ne jamais embarquer de secrets

```dockerfile
# ❌ Le secret reste dans une couche de l'image, même supprimé ensuite
COPY id_rsa /root/.ssh/
ENV API_KEY=abcdef
```

À la place :

- variables d'environnement ou **secrets** Compose ou Swarm à l'exécution ;
- `docker build --secret id=npmrc,src=$HOME/.npmrc` avec `RUN --mount=type=secret,id=npmrc …` pendant le build.

> [!WARNING]
> `docker history --no-trunc image` et `docker inspect` révèlent les variables `ENV` et les commandes de build. Tout ce qui est dans une image est lisible par quiconque peut la télécharger.

## Exécuter avec le moins de privilèges possible

```bash
docker run -d \
  --user 1001:1001 \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --cap-add NET_BIND_SERVICE \
  --security-opt no-new-privileges \
  --pids-limit 200 --memory 256m --cpus 0.5 \
  monapp:1.4
```

| Option | Protection |
| --- | --- |
| `--user` / `USER` | Pas de root dans le conteneur |
| `--read-only` | Système de fichiers immuable |
| `--cap-drop ALL` | Supprime les capacités noyau superflues |
| `no-new-privileges` | Bloque l'élévation par setuid |
| Limites de ressources | Évite qu'un conteneur affame l'hôte |

## Les pratiques à proscrire

- `--privileged` : donne au conteneur un accès quasi total à l'hôte.
- Monter `/var/run/docker.sock` dans un conteneur : c'est l'équivalent d'un accès root à l'hôte. Si un outil l'exige (Traefik, Portainer), montez-le en lecture seule et isolez cet outil.
- Exposer l'API Docker en TCP sans TLS (port 2375).

## Le mode rootless

Docker peut fonctionner **sans root** : le démon et les conteneurs tournent sous un utilisateur ordinaire. En cas d'évasion, l'attaquant n'obtient que les droits de cet utilisateur.

```bash
dockerd-rootless-setuptool.sh install
```

**Podman** propose ce mode nativement, et reste compatible avec la plupart des commandes `docker`.

> [!TIP]
> Le **CIS Docker Benchmark** et l'outil `docker-bench-security` auditent automatiquement la configuration de l'hôte et des conteneurs.

> [!EXERCISE]
> Citez trois améliorations de sécurité pour ce service :
> ```yaml
> services:
>   app:
>     image: monapp:latest
>     privileged: true
>     environment: [DB_PASSWORD=Secret123]
> ```

> [!SOLUTION]
> Fixer une version (`monapp:1.4.2`) au lieu de `latest`. Retirer `privileged: true`. Passer le mot de passe par un `secret` plutôt qu'en clair. On peut aussi ajouter `user:`, `read_only: true`, `cap_drop: [ALL]` et des limites de ressources.
