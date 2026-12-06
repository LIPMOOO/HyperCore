# Subnetting

Dividing a network lets you **separate** uses (workstations, servers, guest Wi-Fi), **limit** broadcasts and **apply** filtering rules between zones.

## The magic number method

1. Find the **interesting octet**: the one where the mask is neither 255 nor 0.
2. **Magic number** = 256 − the mask value in that octet.
3. Networks start at multiples of the magic number.

```text
Address 10.1.37.200/21 → mask 255.255.248.0
Interesting octet: the 3rd (248)  →  magic number = 256 − 248 = 8
Multiples of 8: 0, 8, 16, 24, 32, 40…  37 is between 32 and 40
Network    : 10.1.32.0
Broadcast  : 10.1.39.255
Hosts      : 10.1.32.1 → 10.1.39.254  (2046 hosts)
```

## Splitting a block into equal parts

To divide `192.168.10.0/24` into 4 subnets, borrow 2 bits (2² = 4): `/26`.

| Subnet | Host range | Broadcast |
| --- | --- | --- |
| 192.168.10.0/26 | .1 → .62 | .63 |
| 192.168.10.64/26 | .65 → .126 | .127 |
| 192.168.10.128/26 | .129 → .190 | .191 |
| 192.168.10.192/26 | .193 → .254 | .255 |

## VLSM: sizes that fit the needs

With **variable-length subnet masks**, each subnet gets the size it needs. Always start with **the largest**:

```text
Available block: 172.20.0.0/22 (1022 hosts)

Workstations (400 hosts) → /23 (510)  → 172.20.0.0/23    .0.1   → .1.254
Wi-Fi        (200 hosts) → /24 (254)  → 172.20.2.0/24    .2.1   → .2.254
Servers       (50 hosts) → /26 (62)   → 172.20.3.0/26    .3.1   → .3.62
Management    (20 hosts) → /27 (30)   → 172.20.3.64/27   .3.65  → .3.94
WAN link       (2 hosts) → /30 (2)    → 172.20.3.96/30   .3.97  → .3.98
```

> [!TIP]
> Leave room to grow: an addressing plan lives for years. Also agree on a convention, for example `.1` for the gateway and `.2` to `.9` for infrastructure.

## Summarizing routes

Several contiguous networks can be advertised as **a single route**:

```text
10.4.0.0/24, 10.4.1.0/24, 10.4.2.0/24, 10.4.3.0/24  →  10.4.0.0/22
```

## IPv6 in brief

Addresses are 128 bits long, written in hexadecimal: `2001:db8:12:34::10/64`. Subnets are **always /64**. A site usually receives a /48 or a /56, enough for thousands of subnets. Broadcast disappears and NAT becomes unnecessary. `::1` is the loopback and `fe80::/10` covers link-local addresses.

> [!EXERCISE]
> Starting from `10.10.0.0/24`, plan one network of 100 hosts, one network of 50 hosts and three point-to-point links.

> [!SOLUTION]
> From largest to smallest:
> - 100 hosts → `/25` (126 hosts): `10.10.0.0/25`, hosts .1 → .126
> - 50 hosts → `/26` (62 hosts): `10.10.0.128/26`, hosts .129 → .190
> - links → `/30` (2 hosts): `10.10.0.192/30`, `10.10.0.196/30`, `10.10.0.200/30`
>
> `10.10.0.204` → `.255` is left for later.
