# Installer Docker

## Sous Linux (recommandé pour les serveurs)

### Avec le dépôt officiel (Debian et Ubuntu)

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

### Avec le script de commodité (pour un lab)

```bash
curl -fsSL https://get.docker.com | sudo sh
```

> [!WARNING]
> Lisez toujours un script avant de l'exécuter avec `sudo`. En production, préférez le dépôt officiel, qui se met à jour avec le reste du système.

### Utiliser Docker sans sudo

```bash
sudo usermod -aG docker $USER
newgrp docker        # ou déconnectez-vous puis reconnectez-vous
docker run hello-world
```

> [!WARNING]
> Être membre du groupe `docker` revient à être **root** sur la machine : on peut monter `/` dans un conteneur. Réservez ce groupe aux administrateurs.

## Sous Windows : Docker Desktop

1. Activez **WSL 2** : `wsl --install` dans PowerShell en administrateur, puis redémarrez.
2. Installez **Docker Desktop** depuis le site de Docker.
3. Dans les paramètres, vérifiez que le moteur WSL 2 est utilisé.

> [!NOTE]
> Docker Desktop est gratuit pour un usage personnel, l'éducation et les petites entreprises. Les grandes entreprises ont besoin d'un abonnement. Une alternative libre : installer Docker Engine dans une VM Linux, ce que permet HYPERCORE Studio.

## Vérifier l'installation

```bash
docker version          # versions du client et du serveur (démon)
docker info             # stockage, nombre de conteneurs, cgroups…
docker run --rm hello-world
systemctl status docker
```

## L'architecture

```text
docker (CLI) ──► API REST ──► dockerd (démon) ──► containerd ──► runc ──► processus du conteneur
                 /var/run/docker.sock
```

Le client `docker` peut aussi piloter un démon distant : `docker -H ssh://admin@vm-docker ps`, ou un **contexte** avec `docker context create`.

> [!EXERCISE]
> Après l'installation, `docker ps` répond « permission denied while trying to connect to the Docker daemon socket ». Pourquoi, et comment corriger ?

> [!SOLUTION]
> Votre utilisateur n'a pas accès au socket `/var/run/docker.sock`. Utilisez `sudo docker ps`, ou ajoutez-vous au groupe `docker` (`sudo usermod -aG docker $USER`), puis rouvrez votre session.
