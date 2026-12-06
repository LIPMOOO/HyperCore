# Infrastructure services on Linux

## DNS and DHCP with dnsmasq

**dnsmasq** combines a caching DNS server, a DHCP server and a TFTP server: ideal for a lab or a small site.

```ini
# /etc/dnsmasq.d/lab.conf
interface=eth1
domain=lab.home
local=/lab.home/
expand-hosts

dhcp-range=10.0.50.100,10.0.50.199,255.255.255.0,12h
dhcp-option=option:router,10.0.50.1
dhcp-option=option:dns-server,10.0.50.2
dhcp-host=52:54:00:aa:bb:cc,nas,10.0.50.10        # reservation

server=1.1.1.1
server=9.9.9.9
address=/proxmox.lab.home/10.0.50.5                # static record
```

```bash
sudo systemctl restart dnsmasq
journalctl -u dnsmasq -f                           # live DHCP leases
cat /var/lib/misc/dnsmasq.leases
```

## An authoritative DNS server with BIND

For a public or corporate zone, use **BIND** (or **PowerDNS**, **Knot**):

```text
$TTL 3600
@   IN SOA ns1.example.com. hostmaster.example.com. ( 2026120501 7200 900 1209600 3600 )
    IN NS  ns1.example.com.
    IN MX  10 mail.example.com.
ns1  IN A    203.0.113.10
www  IN A    203.0.113.20
mail IN A    203.0.113.30
@    IN TXT  "v=spf1 mx -all"
```

> [!WARNING]
> Increment the SOA **serial number** with every change. Otherwise, the secondary servers do not fetch the new version of the zone.

## Record types

| Type | Role |
| --- | --- |
| A / AAAA | Name → IPv4 / IPv6 address |
| CNAME | Alias to another name |
| MX | Mail server for the domain |
| TXT | Free text (SPF, DKIM, verifications) |
| SRV | Service: host and port (`_ldap._tcp`, `_sip._tcp`) |
| PTR | Reverse lookup: address → name |
| NS / SOA | Delegation and authority for the zone |

## Time: NTP and chrony

Out-of-sync clocks make Kerberos fail, skew logs and invalidate certificates.

```bash
sudo apt install chrony
chronyc sources -v
chronyc tracking
```

A chrony server can serve time to the local network with the `allow 10.0.0.0/8` directive.

## Centralized logging

Send the logs from all your equipment to an **rsyslog** server (or Graylog, Loki):

```text
# On the client: /etc/rsyslog.d/90-central.conf
*.* @@10.0.50.20:514        # @@ = TCP, @ = UDP
```

> [!EXERCISE]
> In dnsmasq, how do you always give the address `10.0.50.30` to the printer with MAC `00:11:22:33:44:55`, under the name `printer`?

> [!SOLUTION]
> `dhcp-host=00:11:22:33:44:55,printer,10.0.50.30`. With `expand-hosts` and `domain=lab.home`, it will also answer to the name `printer.lab.home`.
