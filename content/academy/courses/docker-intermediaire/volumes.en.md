# Volumes and persistence

A container's writable layer disappears with it. To keep data (databases, uploaded files, configuration), there are three options.

## The three mount types

| Type | Syntax | Managed by | Use |
| --- | --- | --- | --- |
| **Named volume** | `-v pgdata:/var/lib/postgresql/data` | Docker (`/var/lib/docker/volumes`) | Application data: the default choice |
| **Bind mount** | `-v /srv/site:/usr/share/nginx/html:ro` | You (a host path) | Configuration, code under development |
| **tmpfs** | `--tmpfs /tmp` | RAM | Sensitive temporary data |

## Named volumes

```bash
docker volume create data
docker volume ls
docker volume inspect data
docker run -d --name app -v data:/data alpine sleep infinity
docker volume rm data               # not possible while a container uses it
docker volume prune                 # removes unused volumes
```

> [!WARNING]
> `docker volume prune` and `docker system prune --volumes` **permanently** delete volumes that no container uses, including those of a service that was temporarily stopped and removed.

## Bind mounts

```bash
docker run -d -p 8080:80 -v "$PWD/site:/usr/share/nginx/html:ro" nginx:alpine
```

- `:ro` mounts **read-only**: the container cannot change your files.
- Watch out for **permissions**: the UID of the process in the container must be able to read or write the host folder.

## Backing up and restoring a volume

```bash
# Backup: a throwaway container mounts the volume and archives it
docker run --rm -v pgdata:/source:ro -v "$PWD":/backup alpine \
  tar czf /backup/pgdata-$(date +%F).tar.gz -C /source .

# Restore into a new volume
docker volume create pgdata-restored
docker run --rm -v pgdata-restored:/target -v "$PWD":/backup alpine \
  tar xzf /backup/pgdata-2026-12-05.tar.gz -C /target
```

> [!TIP]
> For a database, prefer a **logical export** (`pg_dump`, `mysqldump`) over a live file copy: it is guaranteed to be consistent.
>
> ```bash
> docker exec pg pg_dump -U postgres -Fc mydb > mydb.dump
> ```

## Volume drivers

A volume can also point to a network share, for example over NFS:

```bash
docker volume create --driver local \
  --opt type=nfs --opt o=addr=10.0.50.10,rw,nfsvers=4 --opt device=:/export/docker/app \
  app-nfs
```

> [!EXERCISE]
> You serve a static site with nginx and want to edit the pages from the host, without the container being able to alter them. Which command?

> [!SOLUTION]
> A read-only bind mount:
> `docker run -d -p 8080:80 -v /srv/mysite:/usr/share/nginx/html:ro nginx:alpine`
