# Docker Compose

**Compose** describes a multi-container application in a YAML file: services, networks, volumes and dependencies. A single command starts it.

## A complete example

```yaml
# compose.yaml
name: inventory

services:
  proxy:
    image: caddy:2
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
    networks: [front]
    restart: unless-stopped

  api:
    build: ./api
    environment:
      DATABASE_URL: postgresql://app@db:5432/inventory
    env_file: .env
    depends_on:
      db:
        condition: service_healthy
    networks: [front, back]
    restart: unless-stopped
    deploy:
      resources:
        limits: { cpus: "1.0", memory: 512M }

  db:
    image: postgres:16
    environment:
      POSTGRES_USER: app
      POSTGRES_DB: inventory
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d inventory"]
      interval: 10s
      retries: 5
    networks: [back]
    restart: unless-stopped

networks:
  front:
  back:
    internal: true

volumes:
  pgdata:
  caddy-data:

secrets:
  db_password:
    file: ./secrets/db_password.txt
```

## Commands

```bash
docker compose up -d              # create and start (rebuilds if needed with --build)
docker compose ps                 # service status
docker compose logs -f api        # logs of one service
docker compose exec db psql -U app inventory
docker compose pull && docker compose up -d   # update the images
docker compose down               # stop and remove containers and networks
docker compose down -v            # … and the volumes (careful!)
```

> [!WARNING]
> `docker compose down -v` deletes the stack's **named volumes**, and therefore your data. Keep it for test environments.

## depends_on and health checks

`depends_on` on its own only orders startup. With `condition: service_healthy`, the API waits until the database **actually responds**.

## Variables and environments

Compose automatically reads the `.env` file next to `compose.yaml` for **interpolation**:

```yaml
services:
  web:
    image: "myapp:${VERSION:-latest}"
    ports: ["${PORT_WEB:-8080}:80"]
```

Layer files to handle several environments:

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

> [!TIP]
> Never commit `.env` or `secrets/`. Add them to `.gitignore` and provide a `.env.example` instead.

> [!EXERCISE]
> Your API crashes at startup because the database is not ready yet, even though `depends_on: [db]` is present. What do you fix?

> [!SOLUTION]
> Add a `healthcheck` to the `db` service (`pg_isready`), then use the long form `depends_on: { db: { condition: service_healthy } }`. Also build reconnection retries into the application: in production, the database can restart at any time.
