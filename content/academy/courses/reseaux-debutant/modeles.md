# Les modèles OSI et TCP/IP

Un réseau, c'est une pile de couches : chacune rend un service à celle du dessus. Raisonner par couche permet de **diagnostiquer méthodiquement**.

## Le modèle OSI (7 couches)

| N° | Couche | Rôle | Exemples | Unité |
| --- | --- | --- | --- | --- |
| 7 | Application | Services pour l'utilisateur | HTTP, DNS, SMB, SSH | Données |
| 6 | Présentation | Format, chiffrement | TLS, encodage | Données |
| 5 | Session | Dialogue entre applications | RPC | Données |
| 4 | Transport | De bout en bout, ports | **TCP**, **UDP** | Segment |
| 3 | Réseau | Adressage logique, routage | **IP**, ICMP | Paquet |
| 2 | Liaison | Adressage physique, réseau local | **Ethernet**, Wi-Fi, ARP | Trame |
| 1 | Physique | Signaux, câbles | Cuivre, fibre, radio | Bits |

> [!TIP]
> Moyen mnémotechnique, de la couche 1 à la 7 : « **P**our **L**e **R**éseau, **T**out **S**e **P**asse **A**utomatiquement ».

## Le modèle TCP/IP (4 couches)

C'est le modèle réellement utilisé sur Internet. Il regroupe les couches OSI :

| TCP/IP | Couches OSI |
| --- | --- |
| Application | 5, 6, 7 |
| Transport | 4 |
| Internet | 3 |
| Accès réseau | 1, 2 |

## L'encapsulation

En descendant la pile, chaque couche ajoute son **en-tête** :

```text
[ Ethernet | IP | TCP | HTTP : GET /index.html ] FCS
   MAC dst     IP dst  port 443
   MAC src     IP src  port 51234
```

À l'arrivée, chaque couche retire son en-tête et passe le reste à la couche supérieure.

## TCP ou UDP ?

| | TCP | UDP |
| --- | --- | --- |
| Connexion | Oui (poignée de main en 3 temps) | Non |
| Fiabilité | Accusés de réception, retransmission, ordre garanti | Aucune garantie |
| Vitesse | Plus lente | Très rapide |
| Usages | Web, SSH, SMB, e-mail | DNS, DHCP, voix, vidéo, jeux |

La **poignée de main TCP** : le client envoie `SYN`, le serveur répond `SYN-ACK`, le client confirme par `ACK`.

## Les ports à connaître

| Port | Service | Port | Service |
| --- | --- | --- | --- |
| 20/21 | FTP | 389 / 636 | LDAP / LDAPS |
| 22 | SSH | 443 | HTTPS |
| 25 / 587 | SMTP | 445 | SMB |
| 53 | DNS | 3389 | RDP |
| 67/68 | DHCP | 5985/5986 | WinRM |
| 80 | HTTP | 8006 | Proxmox VE |
| 88 | Kerberos | 161/162 | SNMP |

> [!NOTE]
> Le module **Réseau** de HYPERCORE Studio propose un scanner de ports : essayez-le sur vos VM pour voir quels services elles exposent.

> [!EXERCISE]
> Un utilisateur ne peut pas ouvrir un site web, mais `ping 1.1.1.1` fonctionne. Sur quelles couches cherchez-vous ?

> [!SOLUTION]
> Les couches 1 à 3 fonctionnent jusqu'à Internet, puisque le ping passe. Regardez plus haut : le **DNS** (couche 7) avec `nslookup site.fr`, puis le **port 443** (couche 4) avec `Test-NetConnection site.fr -Port 443`, enfin un proxy ou un certificat.
