# DNS and DHCP integrated with AD

## Active Directory-integrated DNS zones

An **AD-integrated** zone is stored in the directory and replicated with it. Every DC with the DNS role can change it (multi-master), and **secure dynamic updates** only accept authenticated domain machines.

```powershell
Get-DnsServerZone
Add-DnsServerPrimaryZone -NetworkId "192.168.56.0/24" -ReplicationScope Domain   # reverse zone
Add-DnsServerResourceRecordA -ZoneName lab.local -Name intranet -IPv4Address 192.168.56.30
Add-DnsServerResourceRecordCName -ZoneName lab.local -Name www -HostNameAlias intranet.lab.local
```

### Forwarders

AD DNS resolves your domain and passes everything else to **forwarders** (your ISP's DNS, 1.1.1.1…):

```powershell
Set-DnsServerForwarder -IPAddress 1.1.1.1, 9.9.9.9
```

A **conditional forwarder** sends a specific domain to a specific server, for example a partner's domain.

### Scavenging

Dynamic records of machines that no longer exist pile up. Enable **aging and scavenging**, on the zone and on the server:

```powershell
Set-DnsServerZoneAging lab.local -Aging $true -RefreshInterval 7.00:00:00 -NoRefreshInterval 7.00:00:00
Set-DnsServerScavenging -ScavengingState $true -ScavengingInterval 7.00:00:00 -ApplyOnAllZones
```

> [!WARNING]
> Overly aggressive scavenging can delete records of servers whose static IPs were registered dynamically. Records created manually have no timestamp, so they are spared.

## DHCP

### Authorization in AD

A domain-member Windows DHCP server only hands out addresses once it is **authorized** in AD. This protection keeps rogue DHCP servers away.

```powershell
Install-WindowsFeature DHCP -IncludeManagementTools
Add-DhcpServerInDC -DnsName dc01.lab.local -IPAddress 192.168.56.10
Add-DhcpServerv4Scope -Name "Workstations" -StartRange 192.168.56.100 -EndRange 192.168.56.199 -SubnetMask 255.255.255.0
Set-DhcpServerv4OptionValue -ScopeId 192.168.56.0 -Router 192.168.56.1 -DnsServer 192.168.56.10,192.168.56.11 -DnsDomain lab.local
Add-DhcpServerv4Reservation -ScopeId 192.168.56.0 -IPAddress 192.168.56.50 -ClientId "00-15-5D-01-02-03" -Name "Printer-GroundFloor"
```

### Essential options

| Option | Code | Content |
| --- | --- | --- |
| Router | 3 | Default gateway |
| DNS servers | 6 | The AD DNS servers, **never** the Internet router |
| DNS domain name | 15 | `lab.local` |
| NTP servers | 42 | Time source |

### High availability: DHCP failover

Two servers share the scope, in **load balance** mode (50/50) or **hot standby** mode:

```powershell
Add-DhcpServerv4Failover -ComputerName dc01 -PartnerServer dc02 -Name "LAB-Failover" -ScopeId 192.168.56.0 -LoadBalancePercent 50 -SharedSecret (Read-Host)
```

> [!TIP]
> DHCP clients on another subnet need a **DHCP relay** (*ip helper-address*) on the router, because DHCP requests are broadcasts that don't cross routers.

> [!EXERCISE]
> A computer gets a 169.254.x.x address. What do you check?

> [!SOLUTION]
> It is an APIPA address: no DHCP server answered. Check that the server is authorized, that the scope is active and not full (`Get-DhcpServerv4ScopeStatistics`), that a DHCP relay is configured if the computer is on another VLAN, and finally the cable and the port's VLAN.
