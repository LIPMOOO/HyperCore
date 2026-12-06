# Docker Compose

**Compose** décrit une application multiconteneur dans un fichier YAML : services, réseaux, volumes et dépendances. Une seule commande la démarre.

## Un exemple complet

```yaml
# compose.yaml
name: inventaire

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
      DATABASE_URL: postgresql://app@db:5432/inventaire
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
      POSTGRES_DB: inventaire
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d inventaire"]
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

## Les commandes

```bash
docker compose up -d              # créer et démarrer (reconstruit si besoin avec --build)
docker compose ps                 # état des services
docker compose logs -f api        # journaux d'un service
docker compose exec db psql -U app inventaire
docker compose pull && docker compose up -d   # mettre à jour les images
docker compose down               # arrêter et supprimer conteneurs et réseaux
docker compose down -v            # … et les volumes (attention !)
```

> [!WARNING]
> `docker compose down -v` supprime les **volumes nommés** de la pile, donc vos données. Réservez-le aux environnements de test.

## depends_on et les healthchecks

`depends_on` seul ne fait qu'ordonner le démarrage. Avec `condition: service_healthy`, l'API attend que la base **réponde réellement**.

## Variables et environnements

Compose lit automatiquement le fichier `.env` placé à côté de `compose.yaml` pour l'**interpolation** :

```yaml
services:
  web:
    image: "monapp:${VERSION:-latest}"
    ports: ["${PORT_WEB:-8080}:80"]
```

Superposez des fichiers pour gérer plusieurs environnements :

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

> [!TIP]
> Ne versionnez jamais `.env` ni `secrets/`. Ajoutez-les au `.gitignore` et fournissez plutôt un `.env.exemple`.

> [!EXERCISE]
> Votre API plante au démarrage car la base n'est pas encore prête, alors que `depends_on: [db]` est présent. Que corrigez-vous ?

> [!SOLUTION]
> Ajoutez un `healthcheck` au service `db` (`pg_isready`), puis utilisez la forme longue `depends_on: { db: { condition: service_healthy } }`. Prévoyez aussi des tentatives de reconnexion dans l'application : en production, la base peut redémarrer à tout moment.
