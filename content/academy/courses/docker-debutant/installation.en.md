# Installing Docker

## On Linux (recommended for servers)

### From the official repository (Debian and Ubuntu)

```bash
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

### With the convenience script (for a lab)

```bash
curl -fsSL https://get.docker.com | sudo sh
```

> [!WARNING]
> Always read a script before running it with `sudo`. In production, prefer the official repository, which updates along with the rest of the system.

### Using Docker without sudo

```bash
sudo usermod -aG docker $USER
newgrp docker        # or sign out and back in
docker run hello-world
```

> [!WARNING]
> Being a member of the `docker` group is equivalent to being **root** on the machine: you can mount `/` into a container. Keep this group for administrators.

## On Windows: Docker Desktop

1. Enable **WSL 2**: `wsl --install` in PowerShell as administrator, then restart.
2. Install **Docker Desktop** from the Docker website.
3. In the settings, check that the WSL 2 engine is used.

> [!NOTE]
> Docker Desktop is free for personal use, education and small businesses. Large companies need a subscription. A free alternative: install Docker Engine in a Linux VM, which HYPERCORE Studio lets you do.

## Checking the installation

```bash
docker version          # client and server (daemon) versions
docker info             # storage, container count, cgroups…
docker run --rm hello-world
systemctl status docker
```

## Architecture

```text
docker (CLI) ──► REST API ──► dockerd (daemon) ──► containerd ──► runc ──► container process
                 /var/run/docker.sock
```

The `docker` client can also drive a remote daemon: `docker -H ssh://admin@vm-docker ps`, or a **context** with `docker context create`.

> [!EXERCISE]
> After installation, `docker ps` replies “permission denied while trying to connect to the Docker daemon socket”. Why, and how do you fix it?

> [!SOLUTION]
> Your user has no access to the `/var/run/docker.sock` socket. Use `sudo docker ps`, or add yourself to the `docker` group (`sudo usermod -aG docker $USER`), then open a new session.
