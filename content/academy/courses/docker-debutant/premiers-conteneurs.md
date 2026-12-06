# Vos premiers conteneurs

## Lancer un conteneur

```bash
docker run hello-world                   # télécharge l'image si besoin, l'exécute, puis s'arrête
docker run -it --rm alpine sh            # shell interactif, conteneur supprimé à la sortie
docker run -d --name web -p 8080:80 nginx:alpine   # en arrière-plan, port publié
```

| Option | Rôle |
| --- | --- |
| `-d` | Détaché (arrière-plan) |
| `-it` | Interactif, avec un terminal |
| `--rm` | Supprime le conteneur à l'arrêt |
| `--name` | Nom lisible |
| `-p hôte:conteneur` | Publie un port |
| `-e CLE=valeur` | Variable d'environnement |
| `-v source:destination` | Monte un volume ou un dossier |
| `--restart unless-stopped` | Redémarre automatiquement, sauf arrêt volontaire |

## Gérer le cycle de vie

```bash
docker ps                 # conteneurs en cours
docker ps -a              # tous, y compris arrêtés
docker stop web
docker start web
docker restart web
docker rm -f web          # arrêter et supprimer
```

## Observer et entrer dans un conteneur

```bash
docker logs -f web                     # journaux en continu
docker exec -it web sh                 # ouvrir un shell dans le conteneur
docker inspect web                     # configuration complète (JSON)
docker stats                           # CPU et mémoire en temps réel
docker top web                         # processus
```

## Les images

```bash
docker images                          # images locales
docker pull postgres:16
docker image rm nginx:alpine
docker system df                       # espace utilisé
docker system prune                    # nettoyer ce qui n'est plus utilisé
```

> [!TIP]
> Évitez le tag `:latest` en production : il change sans prévenir. Fixez une version précise (`postgres:16.4`) pour que vos déploiements soient reproductibles.

## Exemple : une base PostgreSQL et son interface

```bash
docker volume create pgdata
docker run -d --name pg -e POSTGRES_PASSWORD=MotDePasseSolide -v pgdata:/var/lib/postgresql/data -p 5432:5432 postgres:16
docker exec -it pg psql -U postgres -c "SELECT version();"
```

Les données survivent à `docker rm -f pg`, car elles sont dans le volume `pgdata`.

> [!WARNING]
> Publier `-p 5432:5432` expose la base sur **toutes** les interfaces de la machine, et Docker contourne souvent les règles du pare-feu (UFW). Limitez à la machine locale avec `-p 127.0.0.1:5432:5432` quand l'accès extérieur n'est pas nécessaire.

> [!EXERCISE]
> Lancez un conteneur `httpd:2.4` nommé `apache`, accessible sur le port 8081 de l'hôte, qui redémarre automatiquement. Affichez ensuite ses 20 dernières lignes de journal.

> [!SOLUTION]
> ```bash
> docker run -d --name apache -p 8081:80 --restart unless-stopped httpd:2.4
> docker logs --tail 20 apache
> ```
