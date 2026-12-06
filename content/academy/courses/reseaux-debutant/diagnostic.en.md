# Diagnostic tools

When something breaks, work **from the bottom up**: cable and link, address, gateway, DNS, then the service.

## 1. Local configuration

```bash
ip addr        # Linux: addresses
ip route       # Linux: routes, including the gateway
resolvectl status   # Linux (systemd): DNS
```

```powershell
ipconfig /all                 # Windows: everything
Get-NetIPConfiguration        # PowerShell
```

An address in `169.254.x.x` means **DHCP did not answer**.

## 2. ping: does the machine respond?

```bash
ping -c 4 192.168.1.1      # Linux: 4 packets
ping 192.168.1.1 -n 4      # Windows
```

Reading the result:

| Result | Likely meaning |
| --- | --- |
| Replies, low time | IP connectivity is fine |
| `Request timed out` | Host off, blocked by a firewall, or a routing problem |
| `Destination host unreachable` | No route, or no ARP reply on the local network |
| Partial loss | Saturated link, weak Wi-Fi, faulty cable |

> [!NOTE]
> Windows blocks incoming ping by default. An unanswered ping does not prove the machine is off: test a port it should expose instead.

## 3. traceroute: where does the path stop?

```bash
traceroute 1.1.1.1       # Linux
tracert 1.1.1.1          # Windows
mtr 1.1.1.1              # Linux: continuous traceroute, with statistics
```

Each line is a **router** along the way. Isolated `* * *` lines are often normal, because some routers do not answer. A run of `*` all the way to the end shows where the traffic gets lost.

## 4. DNS

```bash
nslookup intranet.lab.local
dig +short debian.org A
dig @1.1.1.1 debian.org        # query a specific server
```

```powershell
Resolve-DnsName intranet.lab.local
Clear-DnsClientCache
```

## 5. The service: is the port open?

```bash
nc -zv srv01 443          # Linux
ss -tlnp                  # Linux: ports listening locally
```

```powershell
Test-NetConnection srv01 -Port 3389
Get-NetTCPConnection -State Listen
```

## 6. Watching the traffic

**Wireshark** (graphical) and **tcpdump** (command line) show packets one by one:

```bash
sudo tcpdump -i eth0 -n port 53         # DNS queries
sudo tcpdump -i eth0 -n host 10.0.0.5   # traffic from one host
```

> [!TIP]
> In HYPERCORE Studio, the **Tools** tab of the Network module brings together ping, traceroute, DNS, port scanning and Wake-on-LAN, without opening a console.

> [!EXERCISE]
> A computer can ping its gateway but not `8.8.8.8`. The other computers on the network work fine. What do you check?

> [!SOLUTION]
> The gateway configured on the computer: is it the right address? `ip route` or `ipconfig`. Then a local firewall or a VPN that hijacks the routes. Finally the mask: with a mask that is too wide, the computer thinks `8.8.8.8` is local.
