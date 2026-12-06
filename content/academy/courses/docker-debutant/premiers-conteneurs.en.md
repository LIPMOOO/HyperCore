# Your first containers

## Running a container

```bash
docker run hello-world                   # pulls the image if needed, runs it, then stops
docker run -it --rm alpine sh            # interactive shell, container removed on exit
docker run -d --name web -p 8080:80 nginx:alpine   # in the background, port published
```

| Option | Role |
| --- | --- |
| `-d` | Detached (background) |
| `-it` | Interactive, with a terminal |
| `--rm` | Removes the container when it stops |
| `--name` | Readable name |
| `-p host:container` | Publishes a port |
| `-e KEY=value` | Environment variable |
| `-v source:destination` | Mounts a volume or a folder |
| `--restart unless-stopped` | Restarts automatically, unless stopped on purpose |

## Managing the lifecycle

```bash
docker ps                 # running containers
docker ps -a              # all of them, including stopped ones
docker stop web
docker start web
docker restart web
docker rm -f web          # stop and remove
```

## Watching and entering a container

```bash
docker logs -f web                     # follow the logs
docker exec -it web sh                 # open a shell in the container
docker inspect web                     # full configuration (JSON)
docker stats                           # live CPU and memory
docker top web                         # processes
```

## Images

```bash
docker images                          # local images
docker pull postgres:16
docker image rm nginx:alpine
docker system df                       # space used
docker system prune                    # clean up what is no longer used
```

> [!TIP]
> Avoid the `:latest` tag in production: it changes without warning. Pin a specific version (`postgres:16.4`) so your deployments are reproducible.

## Example: a PostgreSQL database

```bash
docker volume create pgdata
docker run -d --name pg -e POSTGRES_PASSWORD=AStrongPassword -v pgdata:/var/lib/postgresql/data -p 5432:5432 postgres:16
docker exec -it pg psql -U postgres -c "SELECT version();"
```

The data survives `docker rm -f pg`, because it lives in the `pgdata` volume.

> [!WARNING]
> Publishing `-p 5432:5432` exposes the database on **all** of the machine's interfaces, and Docker often bypasses firewall rules (UFW). Restrict it to the local machine with `-p 127.0.0.1:5432:5432` when outside access is not needed.

> [!EXERCISE]
> Run an `httpd:2.4` container named `apache`, reachable on host port 8081, that restarts automatically. Then show its last 20 log lines.

> [!SOLUTION]
> ```bash
> docker run -d --name apache -p 8081:80 --restart unless-stopped httpd:2.4
> docker logs --tail 20 apache
> ```
