# IPv4 addressing

An IPv4 address is **32 bits** long, written as 4 decimal bytes: `192.168.1.20`.

## Address and mask

The **mask** separates the **network** part from the **host** part:

```text
Address : 192.168.1.20    11000000.10101000.00000001.00010100
Mask    : 255.255.255.0   11111111.11111111.11111111.00000000
Network : 192.168.1.0     (keep the bits where the mask is 1)
```

**CIDR** notation counts the 1 bits in the mask: `255.255.255.0` is written `/24`.

| CIDR | Mask | Addresses | Usable hosts |
| --- | --- | --- | --- |
| /30 | 255.255.255.252 | 4 | 2 |
| /29 | 255.255.255.248 | 8 | 6 |
| /28 | 255.255.255.240 | 16 | 14 |
| /27 | 255.255.255.224 | 32 | 30 |
| /26 | 255.255.255.192 | 64 | 62 |
| /25 | 255.255.255.128 | 128 | 126 |
| /24 | 255.255.255.0 | 256 | 254 |
| /16 | 255.255.0.0 | 65,536 | 65,534 |

In every network, two addresses are reserved: the **first** one (the network address) and the **last** one (the broadcast address). Hence the formula: hosts = 2^(32 − prefix) − 2.

## Special addresses

| Range | Use |
| --- | --- |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | **Private** (RFC 1918), not routed on the Internet |
| `127.0.0.0/8` | Loopback (`127.0.0.1` = the machine itself) |
| `169.254.0.0/16` | APIPA: automatic address when no DHCP server answers |
| `100.64.0.0/10` | ISP carrier-grade NAT (CGNAT) |
| `224.0.0.0/4` | Multicast |

## The default gateway

To reach an address **outside its network**, a machine sends the packet to its **gateway**, the router. It compares the destination address with its own network using the mask:

```text
Me: 192.168.1.20/24       →  my network: 192.168.1.0
Destination 192.168.1.50  → same network  → sent directly (ARP)
Destination 8.8.8.8       → other network → sent to gateway 192.168.1.1
```

## ARP: from IP to MAC address

On the local network, frames are delivered using the **MAC** address. The **ARP** protocol broadcasts “Who has 192.168.1.50?”, and the machine concerned answers with its MAC.

```bash
ip neigh          # Linux: ARP table
arp -a            # Windows
```

## Configuring a machine

Four pieces of information are needed: **address**, **mask**, **gateway** and **DNS servers**. They are assigned by **DHCP**, or set by hand for servers and network equipment.

> [!EXERCISE]
> A machine has the address `172.16.45.130/26`. Give the network address, the broadcast address and the host range.

> [!SOLUTION]
> A /26 makes blocks of 64 addresses: 0, 64, 128, 192. 130 falls in block 128.
> Network `172.16.45.128`, broadcast `172.16.45.191`, hosts from `172.16.45.129` to `172.16.45.190`.
