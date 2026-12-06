# Filtrer avec nftables

**nftables** remplace iptables sous Linux. Sa syntaxe est unifiée pour IPv4 et IPv6, avec des ensembles et des tables de correspondance.

## Les concepts

- **Table** : un conteneur, d'une **famille** donnée (`ip`, `ip6`, `inet` pour les deux, `bridge`…).
- **Chaîne** : une liste de règles, accrochée à un **hook** (`input`, `forward`, `output`, `prerouting`, `postrouting`), avec une **politique** par défaut.
- **Règle** : des critères de correspondance, puis une action (`accept`, `drop`, `reject`, `counter`, `log`…).

## Un pare-feu de serveur complet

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

Enregistrez-le dans `/etc/nftables.conf`, puis :

```bash
sudo nft -c -f /etc/nftables.conf     # vérifier la syntaxe sans appliquer
sudo systemctl enable --now nftables
sudo nft list ruleset
```

> [!WARNING]
> Travaillez toujours avec un accès de secours (la console de l'hyperviseur) avant de passer une politique en `drop` sur une machine distante. Une erreur, et votre session SSH est coupée.

## Les principes d'un bon filtrage

1. **Tout refuser par défaut**, puis n'autoriser que le nécessaire.
2. Accepter les connexions **établies** dès la première règle : c'est la plus fréquente, et elle accélère le traitement.
3. Restreindre les services d'**administration** (SSH, RDP, interfaces web) à des sources connues.
4. **Journaliser** les refus, avec une limite de débit pour ne pas saturer les journaux.
5. Filtrer aussi le **transit** (forward) sur les routeurs, et **segmenter** les zones (DMZ, LAN, administration).

## Le NAT et la redirection de ports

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

## Et sous Windows ?

Le pare-feu Windows applique les mêmes principes : profils, règles entrantes et sortantes, sources autorisées. Revoyez le chapitre « Durcir un système Windows » du domaine Administration Windows.

> [!EXERCISE]
> Ajoutez une règle qui autorise l'interface web Proxmox (TCP 8006) uniquement depuis l'ensemble `admins`.

> [!SOLUTION]
> `sudo nft add rule inet filtre entree tcp dport 8006 ip saddr @admins accept`. Elle doit se trouver **avant** la règle finale `log … drop`. `nft insert rule` permet d'insérer en tête ou à une position précise (`handle`).
