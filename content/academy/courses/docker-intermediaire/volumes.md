# Volumes et persistance

La couche inscriptible d'un conteneur disparaît avec lui. Pour conserver des données (bases de données, fichiers envoyés, configuration), il existe trois solutions.

## Les trois types de montage

| Type | Syntaxe | Géré par | Usage |
| --- | --- | --- | --- |
| **Volume nommé** | `-v pgdata:/var/lib/postgresql/data` | Docker (`/var/lib/docker/volumes`) | Données d'application : le choix par défaut |
| **Montage lié** (*bind mount*) | `-v /srv/site:/usr/share/nginx/html:ro` | Vous (un chemin de l'hôte) | Configuration, code en développement |
| **tmpfs** | `--tmpfs /tmp` | Mémoire vive | Données temporaires sensibles |

## Les volumes nommés

```bash
docker volume create donnees
docker volume ls
docker volume inspect donnees
docker run -d --name app -v donnees:/data alpine sleep infinity
docker volume rm donnees            # impossible tant qu'un conteneur l'utilise
docker volume prune                 # supprime les volumes non utilisés
```

> [!WARNING]
> `docker volume prune` et `docker system prune --volumes` suppriment **définitivement** les volumes qu'aucun conteneur n'utilise, y compris ceux d'un service temporairement arrêté et supprimé.

## Les montages liés

```bash
docker run -d -p 8080:80 -v "$PWD/site:/usr/share/nginx/html:ro" nginx:alpine
```

- `:ro` monte en **lecture seule** : le conteneur ne peut pas modifier vos fichiers.
- Attention aux **droits** : l'UID du processus dans le conteneur doit pouvoir lire ou écrire le dossier de l'hôte.

## Sauvegarder et restaurer un volume

```bash
# Sauvegarde : un conteneur jetable monte le volume et l'archive
docker run --rm -v pgdata:/source:ro -v "$PWD":/backup alpine \
  tar czf /backup/pgdata-$(date +%F).tar.gz -C /source .

# Restauration dans un nouveau volume
docker volume create pgdata-restaure
docker run --rm -v pgdata-restaure:/cible -v "$PWD":/backup alpine \
  tar xzf /backup/pgdata-2026-12-05.tar.gz -C /cible
```

> [!TIP]
> Pour une base de données, préférez un **export logique** (`pg_dump`, `mysqldump`) à une copie de fichiers à chaud : il est garanti cohérent.
>
> ```bash
> docker exec pg pg_dump -U postgres -Fc mabase > mabase.dump
> ```

## Les pilotes de volume

Un volume peut aussi pointer vers un partage réseau, par exemple en NFS :

```bash
docker volume create --driver local \
  --opt type=nfs --opt o=addr=10.0.50.10,rw,nfsvers=4 --opt device=:/export/docker/app \
  app-nfs
```

> [!EXERCISE]
> Vous servez un site statique avec nginx et voulez modifier les pages depuis l'hôte, sans que le conteneur puisse les altérer. Quelle commande ?

> [!SOLUTION]
> Un montage lié en lecture seule :
> `docker run -d -p 8080:80 -v /srv/monsite:/usr/share/nginx/html:ro nginx:alpine`
