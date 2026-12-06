# Routing

A **router** connects different networks. For each packet, it looks up its **routing table** and picks the **most specific** route, that is, the longest prefix.

## Reading a routing table

```bash
$ ip route
default via 192.168.1.1 dev eth0 proto dhcp metric 100
10.50.0.0/16 via 10.99.0.254 dev lab0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.20
```

```powershell
Get-NetRoute -AddressFamily IPv4 | Sort-Object DestinationPrefix
route print
```

To reach `10.50.3.7`, the `10.50.0.0/16` route (16 bits) wins over `default` (`0.0.0.0/0`, 0 bits).

## Static routes

```bash
sudo ip route add 10.50.0.0/16 via 10.99.0.254            # temporary
# Persistent (Debian, /etc/network/interfaces): up ip route add 10.50.0.0/16 via 10.99.0.254
```

```powershell
New-NetRoute -DestinationPrefix 10.50.0.0/16 -NextHop 10.99.0.254 -InterfaceAlias "Ethernet"
route -p add 10.50.0.0 mask 255.255.0.0 10.99.0.254     # -p = persistent
```

> [!TIP]
> Static routes suit small networks. Beyond a few routers, they become hard to maintain: switch to dynamic routing.

## Dynamic routing

Routers exchange their routes automatically and adapt to failures.

| Protocol | Type | Metric | Use |
| --- | --- | --- | --- |
| **RIP** | Distance vector | Hop count (max 15) | Legacy, teaching |
| **OSPF** | Link state | Cost, based on bandwidth | Enterprise networks |
| **BGP** | Path vector | Attributes, policies | Internet, ISPs, multi-site |

With **OSPF**, each router knows the full map of its area and computes the best paths with Dijkstra's algorithm. Area 0 (the *backbone*) connects all the others.

```text
router ospf 1
 network 10.0.10.0 0.0.0.255 area 0
 network 10.0.20.0 0.0.0.255 area 0
```

On Linux, **FRRouting** provides OSPF and BGP.

## Administrative distance

When several protocols offer a route to the same network, the router prefers the most trustworthy source:

| Source | Distance (Cisco) |
| --- | --- |
| Directly connected | 0 |
| Static | 1 |
| OSPF | 110 |
| RIP | 120 |

## NAT

Private addresses are not routed on the Internet. The edge router performs **NAT/PAT**: it replaces the private source address with its public address and records the port mapping.

```bash
sudo nft add table ip nat
sudo nft add chain ip nat postrouting '{ type nat hook postrouting priority 100; }'
sudo nft add rule ip nat postrouting oifname "eth0" masquerade
```

> [!EXERCISE]
> A router has `10.0.0.0/8 via R1`, `10.20.0.0/16 via R2` and `10.20.30.0/24 via R3`. Where do packets to `10.20.30.40`, `10.20.99.1` and `10.99.0.1` go?

> [!SOLUTION]
> `10.20.30.40` → R3 (/24). `10.20.99.1` → R2 (/16). `10.99.0.1` → R1 (/8). The most specific route always wins.
