# VPN and monitoring

## WireGuard: a modern, simple VPN

**WireGuard** is built into the Linux kernel and available on Windows, macOS and Android. It is fast, and its configuration fits in a few lines.

### Generating the keys

```bash
wg genkey | tee server.key | wg pubkey > server.pub
wg genkey | tee laptop.key | wg pubkey > laptop.pub
```

### The server (`/etc/wireguard/wg0.conf`)

```ini
[Interface]
Address = 10.66.0.1/24
ListenPort = 51820
PrivateKey = <contents of server.key>

[Peer]
# On-call laptop
PublicKey = <contents of laptop.pub>
AllowedIPs = 10.66.0.2/32
```

### The client

```ini
[Interface]
Address = 10.66.0.2/24
PrivateKey = <contents of laptop.key>
DNS = 10.0.50.2

[Peer]
PublicKey = <contents of server.pub>
Endpoint = vpn.example.com:51820
AllowedIPs = 10.0.0.0/8, 10.66.0.0/24     # split tunnel: internal networks only
PersistentKeepalive = 25
```

```bash
sudo systemctl enable --now wg-quick@wg0
sudo wg show
```

> [!TIP]
> `AllowedIPs` acts both as a **routing table** (what goes into the tunnel) and as a **filter** (the sources accepted from that peer). `0.0.0.0/0` sends all traffic through the VPN.

Don't forget to open UDP port 51820 on the firewall, enable IP forwarding on the server, and add a route or NAT so the LAN can reply to VPN clients.

## Monitoring your infrastructure

### What to monitor

| Level | Indicators |
| --- | --- |
| Availability | Ping, ports, web pages, certificates |
| System | CPU, memory, disk, load, services |
| Network | Throughput and errors per interface, link status |
| Applications | Response time, queues, errors |

### SNMP

Most network equipment exposes its counters over **SNMP** (UDP 161):

```bash
snmpwalk -v2c -c public 10.0.0.1 1.3.6.1.2.1.1          # system information
snmpwalk -v2c -c public 10.0.0.1 IF-MIB::ifHCInOctets   # inbound bytes per interface
```

> [!WARNING]
> SNMP v1 and v2c send the *community* (the password) in clear text. In production, use **SNMPv3** with authentication and encryption, and an ACL that restricts the sources.

### Tools

- **Zabbix**, **LibreNMS**, **Centreon**: full monitoring, SNMP discovery, alerts.
- **Prometheus + Grafana**: metrics and dashboards, ideal with containers.
- **Uptime Kuma**: web service availability, very easy to deploy.

The **Network** module in HYPERCORE Studio already monitors the availability of your devices and alerts you discreetly when something goes down: a good starting point for a homelab.

> [!EXERCISE]
> A WireGuard client connects (`wg show` shows a recent *handshake*) but cannot reach the LAN servers. What do you check?

> [!SOLUTION]
> Forwarding on the VPN server (`net.ipv4.ip_forward=1`). The client's `AllowedIPs`, which must include the LAN. The firewall (`forward` chain). Finally the return path: the LAN servers must know how to send traffic back to `10.66.0.0/24`, via a route on the gateway or a `masquerade` on the VPN server.
