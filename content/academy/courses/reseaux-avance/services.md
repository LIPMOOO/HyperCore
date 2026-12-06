# Services d'infrastructure sous Linux

## DNS et DHCP avec dnsmasq

**dnsmasq** réunit un serveur DNS cache, un serveur DHCP et un serveur TFTP : c'est idéal pour un lab ou un site modeste.

```ini
# /etc/dnsmasq.d/lab.conf
interface=eth1
domain=lab.home
local=/lab.home/
expand-hosts

dhcp-range=10.0.50.100,10.0.50.199,255.255.255.0,12h
dhcp-option=option:router,10.0.50.1
dhcp-option=option:dns-server,10.0.50.2
dhcp-host=52:54:00:aa:bb:cc,nas,10.0.50.10        # réservation

server=1.1.1.1
server=9.9.9.9
address=/proxmox.lab.home/10.0.50.5                # enregistrement statique
```

```bash
sudo systemctl restart dnsmasq
journalctl -u dnsmasq -f                           # attributions DHCP en direct
cat /var/lib/misc/dnsmasq.leases
```

## Un DNS faisant autorité avec BIND

Pour une zone publique ou d'entreprise, on utilise **BIND** (ou **PowerDNS**, **Knot**) :

```text
$TTL 3600
@   IN SOA ns1.exemple.fr. hostmaster.exemple.fr. ( 2026120501 7200 900 1209600 3600 )
    IN NS  ns1.exemple.fr.
    IN MX  10 mail.exemple.fr.
ns1  IN A    203.0.113.10
www  IN A    203.0.113.20
mail IN A    203.0.113.30
@    IN TXT  "v=spf1 mx -all"
```

> [!WARNING]
> Incrémentez le **numéro de série** du SOA à chaque modification. Sans cela, les serveurs secondaires ne récupèrent pas la nouvelle version de la zone.

## Les types d'enregistrements

| Type | Rôle |
| --- | --- |
| A / AAAA | Nom → adresse IPv4 / IPv6 |
| CNAME | Alias vers un autre nom |
| MX | Serveur de messagerie du domaine |
| TXT | Texte libre (SPF, DKIM, vérifications) |
| SRV | Service : hôte et port (`_ldap._tcp`, `_sip._tcp`) |
| PTR | Résolution inverse : adresse → nom |
| NS / SOA | Délégation et autorité de la zone |

## Le temps : NTP et chrony

Des horloges désynchronisées font échouer Kerberos, faussent les journaux et invalident les certificats.

```bash
sudo apt install chrony
chronyc sources -v
chronyc tracking
```

Un serveur chrony peut servir l'heure au réseau local avec la directive `allow 10.0.0.0/8`.

## Les journaux centralisés

Envoyez les journaux de tous vos équipements vers un serveur **rsyslog** (ou Graylog, Loki) :

```text
# Sur le client : /etc/rsyslog.d/90-central.conf
*.* @@10.0.50.20:514        # @@ = TCP, @ = UDP
```

> [!EXERCISE]
> Dans dnsmasq, comment attribuer toujours l'adresse `10.0.50.30` à l'imprimante de MAC `00:11:22:33:44:55`, sous le nom `imprimante` ?

> [!SOLUTION]
> `dhcp-host=00:11:22:33:44:55,imprimante,10.0.50.30`. Avec `expand-hosts` et `domain=lab.home`, elle répondra aussi au nom `imprimante.lab.home`.
