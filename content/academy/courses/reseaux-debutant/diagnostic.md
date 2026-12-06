# Les outils de diagnostic

Face à une panne, procédez **du bas vers le haut** : câble et lien, adresse, passerelle, DNS, puis service.

## 1. La configuration locale

```bash
ip addr        # Linux : adresses
ip route       # Linux : routes, dont la passerelle
resolvectl status   # Linux (systemd) : DNS
```

```powershell
ipconfig /all                 # Windows : tout
Get-NetIPConfiguration        # PowerShell
```

Une adresse en `169.254.x.x` signifie que **le DHCP n'a pas répondu**.

## 2. ping : la machine répond-elle ?

```bash
ping -c 4 192.168.1.1      # Linux : 4 paquets
ping 192.168.1.1 -n 4      # Windows
```

Interprétez le résultat :

| Résultat | Signification probable |
| --- | --- |
| Réponses, temps faible | La connectivité IP est correcte |
| `Délai d'attente dépassé` | Hôte éteint, filtré par un pare-feu, ou problème de route |
| `Hôte de destination inaccessible` | Pas de route, ou ARP sans réponse sur le réseau local |
| Pertes partielles | Lien saturé, Wi-Fi faible, câble défectueux |

> [!NOTE]
> Windows bloque le ping entrant par défaut. Un ping sans réponse ne prouve pas que la machine est éteinte : testez plutôt un port qu'elle doit exposer.

## 3. traceroute : où le trajet s'arrête-t-il ?

```bash
traceroute 1.1.1.1       # Linux
tracert 1.1.1.1          # Windows
mtr 1.1.1.1              # Linux : traceroute en continu, avec statistiques
```

Chaque ligne est un **routeur** traversé. Des `* * *` isolés sont souvent normaux, car certains routeurs ne répondent pas. Une série de `*` jusqu'à la fin indique l'endroit où le trafic se perd.

## 4. Le DNS

```bash
nslookup intranet.lab.local
dig +short debian.org A
dig @1.1.1.1 debian.org        # interroger un serveur précis
```

```powershell
Resolve-DnsName intranet.lab.local
Clear-DnsClientCache
```

## 5. Le service : le port est-il ouvert ?

```bash
nc -zv srv01 443          # Linux
ss -tlnp                  # Linux : ports en écoute localement
```

```powershell
Test-NetConnection srv01 -Port 3389
Get-NetTCPConnection -State Listen
```

## 6. Observer le trafic

**Wireshark** (graphique) et **tcpdump** (en ligne de commande) montrent les paquets un par un :

```bash
sudo tcpdump -i eth0 -n port 53         # requêtes DNS
sudo tcpdump -i eth0 -n host 10.0.0.5   # trafic d'un hôte
```

> [!TIP]
> Dans HYPERCORE Studio, l'onglet **Outils** du module Réseau réunit ping, traceroute, DNS, scan de ports et Wake-on-LAN, sans ouvrir de console.

> [!EXERCISE]
> Un poste ping sa passerelle mais pas `8.8.8.8`. Les autres postes du réseau fonctionnent. Que vérifiez-vous ?

> [!SOLUTION]
> La passerelle configurée sur le poste : est-ce la bonne adresse ? `ip route` ou `ipconfig`. Puis un éventuel pare-feu local ou un VPN qui détourne les routes. Enfin le masque : avec un masque trop large, le poste croit `8.8.8.8` local.
