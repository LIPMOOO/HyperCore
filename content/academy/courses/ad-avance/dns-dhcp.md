# DNS et DHCP intégrés à AD

## Les zones DNS intégrées à Active Directory

Une zone **intégrée à AD** est stockée dans l'annuaire et répliquée avec lui. Tous les DC qui ont le rôle DNS peuvent la modifier (multimaître), et les **mises à jour dynamiques sécurisées** n'acceptent que les machines authentifiées du domaine.

```powershell
Get-DnsServerZone
Add-DnsServerPrimaryZone -NetworkId "192.168.56.0/24" -ReplicationScope Domain   # zone inverse
Add-DnsServerResourceRecordA -ZoneName lab.local -Name intranet -IPv4Address 192.168.56.30
Add-DnsServerResourceRecordCName -ZoneName lab.local -Name www -HostNameAlias intranet.lab.local
```

### Les redirecteurs

Le DNS d'AD résout votre domaine et transmet le reste à des **redirecteurs** (DNS du fournisseur d'accès, 1.1.1.1…) :

```powershell
Set-DnsServerForwarder -IPAddress 1.1.1.1, 9.9.9.9
```

Un **redirecteur conditionnel** envoie un domaine précis vers un serveur précis, par exemple le domaine d'un partenaire.

### Le nettoyage (scavenging)

Les enregistrements dynamiques de machines disparues s'accumulent. Activez le **vieillissement et le nettoyage**, sur la zone et sur le serveur :

```powershell
Set-DnsServerZoneAging lab.local -Aging $true -RefreshInterval 7.00:00:00 -NoRefreshInterval 7.00:00:00
Set-DnsServerScavenging -ScavengingState $true -ScavengingInterval 7.00:00:00 -ApplyOnAllZones
```

> [!WARNING]
> Un nettoyage trop agressif peut supprimer les enregistrements de serveurs à IP fixe enregistrés manuellement. Ces enregistrements statiques n'ont pas d'horodatage, ils sont donc épargnés.

## DHCP

### Autorisation dans AD

Un serveur DHCP Windows membre du domaine ne distribue des adresses qu'une fois **autorisé** dans AD. Cette protection évite les serveurs DHCP sauvages.

```powershell
Install-WindowsFeature DHCP -IncludeManagementTools
Add-DhcpServerInDC -DnsName dc01.lab.local -IPAddress 192.168.56.10
Add-DhcpServerv4Scope -Name "Postes" -StartRange 192.168.56.100 -EndRange 192.168.56.199 -SubnetMask 255.255.255.0
Set-DhcpServerv4OptionValue -ScopeId 192.168.56.0 -Router 192.168.56.1 -DnsServer 192.168.56.10,192.168.56.11 -DnsDomain lab.local
Add-DhcpServerv4Reservation -ScopeId 192.168.56.0 -IPAddress 192.168.56.50 -ClientId "00-15-5D-01-02-03" -Name "Imprimante-RDC"
```

### Les options essentielles

| Option | Code | Contenu |
| --- | --- | --- |
| Routeur | 3 | Passerelle par défaut |
| Serveurs DNS | 6 | Les DNS d'AD, **jamais** la box |
| Nom de domaine DNS | 15 | `lab.local` |
| Serveurs NTP | 42 | Source de temps |

### La haute disponibilité : le basculement DHCP

Deux serveurs partagent l'étendue, en mode **équilibrage de charge** (50/50) ou en **serveur de secours** :

```powershell
Add-DhcpServerv4Failover -ComputerName dc01 -PartnerServer dc02 -Name "LAB-Failover" -ScopeId 192.168.56.0 -LoadBalancePercent 50 -SharedSecret (Read-Host)
```

> [!TIP]
> Les clients DHCP sur un autre sous-réseau ont besoin d'un **relais DHCP** (*ip helper-address*) sur le routeur, car les requêtes DHCP sont des diffusions qui ne traversent pas les routeurs.

> [!EXERCISE]
> Un poste reçoit une adresse en 169.254.x.x. Que vérifiez-vous ?

> [!SOLUTION]
> C'est une adresse APIPA : aucun serveur DHCP n'a répondu. Vérifiez que le serveur est autorisé, que l'étendue est active et n'est pas pleine (`Get-DhcpServerv4ScopeStatistics`), que le relais DHCP est configuré si le poste est sur un autre VLAN, et enfin le câble et le VLAN du port.
