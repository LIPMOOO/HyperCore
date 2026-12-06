# Building an image with a Dockerfile

A **Dockerfile** describes, instruction by instruction, how to build an image.

## An annotated example

```dockerfile
# Official, lightweight base image, pinned version
FROM python:3.12-slim

# Metadata
LABEL org.opencontainers.image.title="inventory-api"

# Working directory
WORKDIR /app

# Dependencies first: this layer stays cached as long as requirements.txt does not change
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Then the code, which changes often
COPY . .

# Unprivileged user
RUN useradd --system --uid 1001 app
USER app

# Document the port and set the startup command
EXPOSE 8000
HEALTHCHECK --interval=30s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["gunicorn", "-b", "0.0.0.0:8000", "app:app"]
```

```bash
docker build -t inventory-api:1.0 .
docker run -d -p 8000:8000 inventory-api:1.0
```

## The main instructions

| Instruction | Role |
| --- | --- |
| `FROM` | Base image |
| `RUN` | Runs a command during the build (creates a layer) |
| `COPY` / `ADD` | Copies files (`ADD` can also extract archives) |
| `WORKDIR` | Changes the current directory |
| `ENV` / `ARG` | Environment variable / build variable |
| `EXPOSE` | Documents a port (does not publish it) |
| `USER` | User to run as |
| `CMD` / `ENTRYPOINT` | Command run when the container starts |
| `HEALTHCHECK` | Health check command |

## The layer cache

Each instruction creates a **layer**. Docker reuses layers as long as nothing has changed **above them**. So put stable items at the top and frequently changing ones at the bottom.

> [!TIP]
> Add a `.dockerignore` file (`.git`, `node_modules`, `*.log`, `.env`). The build context is lighter, and you don't risk baking secrets into the image.

## Multi-stage builds

Compile in a full image, then copy only the result into a minimal image:

```dockerfile
FROM golang:1.23 AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /out/tool .

FROM gcr.io/distroless/static-debian12
COPY --from=build /out/tool /tool
USER nonroot
ENTRYPOINT ["/tool"]
```

The final image weighs a few MB, with no compiler and no shell: its attack surface is reduced.

## CMD or ENTRYPOINT?

- `ENTRYPOINT`: the container's executable.
- `CMD`: its default arguments, which can be overridden on the fly.

```dockerfile
ENTRYPOINT ["ping"]
CMD ["-c", "4", "1.1.1.1"]
```

`docker run my-ping` runs `ping -c 4 1.1.1.1`. `docker run my-ping 8.8.8.8` runs `ping 8.8.8.8`.

## Publishing an image

```bash
docker tag inventory-api:1.0 registry.lab.local/tools/inventory-api:1.0
docker login registry.lab.local
docker push registry.lab.local/tools/inventory-api:1.0
```

> [!EXERCISE]
> Why does this Dockerfile rebuild the dependencies every time the code changes?
> ```dockerfile
> COPY . .
> RUN npm ci
> ```

> [!SOLUTION]
> `COPY . .` invalidates the cache as soon as any file changes, so `npm ci` runs again every time. Copy `package.json` and `package-lock.json` first, run `RUN npm ci`, and only then `COPY . .`.
