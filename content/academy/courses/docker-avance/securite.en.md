# Securing images and containers

## Images: start from a healthy base

- Use **official** or verified-publisher images, with a **pinned** version.
- Prefer **minimal** bases (`-slim`, `alpine`, `distroless`): fewer packages, so fewer vulnerabilities.
- **Rebuild** your images regularly to pick up fixes in the base.
- **Scan** for vulnerabilities:

```bash
docker scout cves myapp:1.4
trivy image --severity HIGH,CRITICAL myapp:1.4
```

## Never bake in secrets

```dockerfile
# ❌ The secret stays in an image layer, even if deleted later
COPY id_rsa /root/.ssh/
ENV API_KEY=abcdef
```

Instead:

- environment variables or Compose/Swarm **secrets** at run time;
- `docker build --secret id=npmrc,src=$HOME/.npmrc` with `RUN --mount=type=secret,id=npmrc …` during the build.

> [!WARNING]
> `docker history --no-trunc image` and `docker inspect` reveal `ENV` variables and build commands. Anything in an image can be read by anyone who can pull it.

## Run with the least privilege possible

```bash
docker run -d \
  --user 1001:1001 \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --cap-add NET_BIND_SERVICE \
  --security-opt no-new-privileges \
  --pids-limit 200 --memory 256m --cpus 0.5 \
  myapp:1.4
```

| Option | Protection |
| --- | --- |
| `--user` / `USER` | No root inside the container |
| `--read-only` | Immutable file system |
| `--cap-drop ALL` | Removes unneeded kernel capabilities |
| `no-new-privileges` | Blocks escalation through setuid |
| Resource limits | Keeps one container from starving the host |

## Practices to avoid

- `--privileged`: gives the container almost full access to the host.
- Mounting `/var/run/docker.sock` into a container: it is equivalent to root access on the host. If a tool requires it (Traefik, Portainer), mount it read-only and isolate that tool.
- Exposing the Docker API over TCP without TLS (port 2375).

## Rootless mode

Docker can run **without root**: the daemon and the containers run as an ordinary user. If a container is escaped, the attacker only gets that user's rights.

```bash
dockerd-rootless-setuptool.sh install
```

**Podman** offers this mode natively, and remains compatible with most `docker` commands.

> [!TIP]
> The **CIS Docker Benchmark** and the `docker-bench-security` tool automatically audit the configuration of the host and its containers.

> [!EXERCISE]
> Name three security improvements for this service:
> ```yaml
> services:
>   app:
>     image: myapp:latest
>     privileged: true
>     environment: [DB_PASSWORD=Secret123]
> ```

> [!SOLUTION]
> Pin a version (`myapp:1.4.2`) instead of `latest`. Remove `privileged: true`. Pass the password through a `secret` rather than in clear text. You can also add `user:`, `read_only: true`, `cap_drop: [ALL]` and resource limits.
