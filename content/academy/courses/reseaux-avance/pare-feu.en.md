# Filtering with nftables

**nftables** replaces iptables on Linux. Its syntax is unified for IPv4 and IPv6, with sets and maps.

## Concepts

- **Table**: a container of a given **family** (`ip`, `ip6`, `inet` for both, `bridge`…).
- **Chain**: a list of rules, attached to a **hook** (`input`, `forward`, `output`, `prerouting`, `postrouting`), with a default **policy**.
- **Rule**: match criteria, then an action (`accept`, `drop`, `reject`, `counter`, `log`…).

## A complete server firewall

The table and chain names below (`filtre`, `entree`, `transit`, `sortie`) are just labels; keep or rename them as you like.

```text
#!/usr/sbin/nft -f
flush ruleset

table inet filtre {
    set admins {
        type ipv4_addr
        flags interval
        elements = { 10.0.99.0/24, 192.168.1.50 }
    }

    chain entree {
        type filter hook input priority 0; policy drop;

        ct state established,related accept
        ct state invalid drop
        iif lo accept

        ip protocol icmp icmp type { echo-request, destination-unreachable, time-exceeded } limit rate 10/second accept
        ip6 nexthdr icmpv6 accept

        tcp dport 22 ip saddr @admins accept
        tcp dport { 80, 443 } accept

        counter log prefix "nft-drop: " level info drop
    }

    chain transit {
        type filter hook forward priority 0; policy drop;
    }

    chain sortie {
        type filter hook output priority 0; policy accept;
    }
}
```

Save it as `/etc/nftables.conf`, then:

```bash
sudo nft -c -f /etc/nftables.conf     # check the syntax without applying
sudo systemctl enable --now nftables
sudo nft list ruleset
```

> [!WARNING]
> Always keep a fallback access (the hypervisor console) before switching a policy to `drop` on a remote machine. One mistake and your SSH session is cut off.

## Principles of good filtering

1. **Deny everything by default**, then allow only what is needed.
2. Accept **established** connections in the very first rule: it is the most frequent match, and it speeds up processing.
3. Restrict **administration** services (SSH, RDP, web interfaces) to known sources.
4. **Log** denials, with a rate limit so the logs are not flooded.
5. Also filter **transit** traffic (forward) on routers, and **segment** zones (DMZ, LAN, administration).

## NAT and port forwarding

```text
table ip nat {
    chain prerouting {
        type nat hook prerouting priority -100;
        iifname "eth0" tcp dport 8443 dnat to 10.0.20.15:443
    }
    chain postrouting {
        type nat hook postrouting priority 100;
        oifname "eth0" masquerade
    }
}
```

## What about Windows?

Windows Firewall applies the same principles: profiles, inbound and outbound rules, allowed sources. See the “Hardening a Windows system” chapter in the Windows administration domain.

> [!EXERCISE]
> Add a rule that allows the Proxmox web interface (TCP 8006) only from the `admins` set.

> [!SOLUTION]
> `sudo nft add rule inet filtre entree tcp dport 8006 ip saddr @admins accept`. It must come **before** the final `log … drop` rule. `nft insert rule` inserts at the top or at a specific position (`handle`).
