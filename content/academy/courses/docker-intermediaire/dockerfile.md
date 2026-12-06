# Construire une image avec un Dockerfile

Un **Dockerfile** décrit, instruction par instruction, comment construire une image.

## Un exemple commenté

```dockerfile
# Image de base officielle et légère, version fixée
FROM python:3.12-slim

# Métadonnées
LABEL org.opencontainers.image.title="api-inventaire"

# Dossier de travail
WORKDIR /app

# Dépendances d'abord : cette couche reste en cache tant que requirements.txt ne change pas
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Puis le code, qui change souvent
COPY . .

# Utilisateur non privilégié
RUN useradd --system --uid 1001 app
USER app

# Documentation du port et commande de démarrage
EXPOSE 8000
HEALTHCHECK --interval=30s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["gunicorn", "-b", "0.0.0.0:8000", "app:app"]
```

```bash
docker build -t api-inventaire:1.0 .
docker run -d -p 8000:8000 api-inventaire:1.0
```

## Les instructions principales

| Instruction | Rôle |
| --- | --- |
| `FROM` | Image de base |
| `RUN` | Exécute une commande pendant le build (crée une couche) |
| `COPY` / `ADD` | Copie des fichiers (`ADD` sait aussi extraire des archives) |
| `WORKDIR` | Change de dossier courant |
| `ENV` / `ARG` | Variable d'environnement / variable de build |
| `EXPOSE` | Documente un port (ne le publie pas) |
| `USER` | Utilisateur d'exécution |
| `CMD` / `ENTRYPOINT` | Commande lancée au démarrage du conteneur |
| `HEALTHCHECK` | Commande de vérification de santé |

## Le cache des couches

Chaque instruction crée une **couche**. Docker réutilise les couches tant que rien n'a changé **au-dessus d'elles**. On place donc les éléments stables en haut et ceux qui changent souvent en bas.

> [!TIP]
> Ajoutez un fichier `.dockerignore` (`.git`, `node_modules`, `*.log`, `.env`). Le contexte de build est plus léger, et vous ne risquez pas d'embarquer des secrets dans l'image.

## Le build multi-étapes

Compilez dans une image complète, puis copiez uniquement le résultat dans une image minimale :

```dockerfile
FROM golang:1.23 AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /out/outil .

FROM gcr.io/distroless/static-debian12
COPY --from=build /out/outil /outil
USER nonroot
ENTRYPOINT ["/outil"]
```

L'image finale pèse quelques Mo, sans compilateur ni shell : sa surface d'attaque est réduite.

## CMD ou ENTRYPOINT ?

- `ENTRYPOINT` : l'exécutable du conteneur.
- `CMD` : ses arguments par défaut, que l'on peut remplacer à la volée.

```dockerfile
ENTRYPOINT ["ping"]
CMD ["-c", "4", "1.1.1.1"]
```

`docker run mon-ping` exécute `ping -c 4 1.1.1.1`. `docker run mon-ping 8.8.8.8` exécute `ping 8.8.8.8`.

## Publier une image

```bash
docker tag api-inventaire:1.0 registre.lab.local/outils/api-inventaire:1.0
docker login registre.lab.local
docker push registre.lab.local/outils/api-inventaire:1.0
```

> [!EXERCISE]
> Pourquoi ce Dockerfile reconstruit-il les dépendances à chaque modification du code ?
> ```dockerfile
> COPY . .
> RUN npm ci
> ```

> [!SOLUTION]
> `COPY . .` invalide le cache dès qu'un fichier change, donc `npm ci` est relancé à chaque fois. Copiez d'abord `package.json` et `package-lock.json`, lancez `RUN npm ci`, puis seulement `COPY . .`.
