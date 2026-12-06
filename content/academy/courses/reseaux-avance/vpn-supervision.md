# VPN et supervision

## WireGuard : un VPN moderne et simple

**WireGuard** est intégré au noyau Linux et disponible sous Windows, macOS et Android. Il est rapide, et sa configuration tient en quelques lignes.

### Générer les clés

```bash
wg genkey | tee serveur.key | wg pubkey > serveur.pub
wg genkey | tee portable.key | wg pubkey > portable.pub
```

### Le serveur (`/etc/wireguard/wg0.conf`)

```ini
[Interface]
Address = 10.66.0.1/24
ListenPort = 51820
PrivateKey = <contenu de serveur.key>

[Peer]
# Portable d'astreinte
PublicKey = <contenu de portable.pub>
AllowedIPs = 10.66.0.2/32
```

### Le client

```ini
[Interface]
Address = 10.66.0.2/24
PrivateKey = <contenu de portable.key>
DNS = 10.0.50.2

[Peer]
PublicKey = <contenu de serveur.pub>
Endpoint = vpn.exemple.fr:51820
AllowedIPs = 10.0.0.0/8, 10.66.0.0/24     # tunnel partiel : seulement les réseaux internes
PersistentKeepalive = 25
```

```bash
sudo systemctl enable --now wg-quick@wg0
sudo wg show
```

> [!TIP]
> `AllowedIPs` sert à la fois de **table de routage** (ce qui part dans le tunnel) et de **filtre** (les sources acceptées de ce pair). `0.0.0.0/0` fait passer tout le trafic par le VPN.

N'oubliez pas : ouvrir le port UDP 51820 sur le pare-feu, activer le routage IP sur le serveur, et ajouter une route ou du NAT pour que le LAN puisse répondre aux clients VPN.

## Superviser son infrastructure

### Ce qu'il faut surveiller

| Niveau | Indicateurs |
| --- | --- |
| Disponibilité | Ping, ports, pages web, certificats |
| Système | CPU, mémoire, disque, charge, services |
| Réseau | Débit et erreurs par interface, état des liens |
| Applications | Temps de réponse, files d'attente, erreurs |

### SNMP

La plupart des équipements réseau exposent leurs compteurs par **SNMP** (UDP 161) :

```bash
snmpwalk -v2c -c public 10.0.0.1 1.3.6.1.2.1.1          # informations système
snmpwalk -v2c -c public 10.0.0.1 IF-MIB::ifHCInOctets   # octets entrants par interface
```

> [!WARNING]
> SNMP v1 et v2c transmettent la *communauté* (le mot de passe) en clair. En production, utilisez **SNMPv3** avec authentification et chiffrement, et une ACL qui restreint les sources.

### Les outils

- **Zabbix**, **LibreNMS**, **Centreon** : supervision complète, découverte SNMP, alertes.
- **Prometheus + Grafana** : métriques et tableaux de bord, idéal avec les conteneurs.
- **Uptime Kuma** : disponibilité des services web, très simple à déployer.

Le module **Réseau** de HYPERCORE Studio surveille déjà la disponibilité de vos équipements et vous alerte discrètement en cas de panne : c'est un bon point de départ pour un homelab.

> [!EXERCISE]
> Un client WireGuard se connecte (`wg show` indique un *handshake* récent) mais ne joint pas les serveurs du LAN. Que vérifiez-vous ?

> [!SOLUTION]
> Le routage sur le serveur VPN (`net.ipv4.ip_forward=1`). Les `AllowedIPs` du client, qui doivent inclure le LAN. Le pare-feu (chaîne `forward`). Enfin le chemin retour : les serveurs du LAN doivent savoir renvoyer vers `10.66.0.0/24`, via une route sur la passerelle ou un `masquerade` sur le serveur VPN.
