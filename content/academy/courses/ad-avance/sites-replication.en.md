# Sites and replication

## Why sites?

A **site** groups subnets linked by fast connections. It is used to:

- **locate** services: a computer in Lyon authenticates against a DC in Lyon;
- **control replication**: frequent within a site, scheduled and compressed between sites;
- **apply GPOs** by geographic location.

```powershell
New-ADReplicationSite -Name "Lyon"
New-ADReplicationSubnet -Name "10.20.0.0/16" -Site "Lyon"
New-ADReplicationSiteLink -Name "Paris-Lyon" -SitesIncluded "Default-First-Site-Name","Lyon" -Cost 100 -ReplicationFrequencyInMinutes 15
Move-ADDirectoryServer -Identity DC-LYON -Site "Lyon"
```

> [!WARNING]
> An undeclared subnet attaches its clients to a random site. Computers may then authenticate on the other side of the country, across the WAN.

## How replication works

- The **KCC** (*Knowledge Consistency Checker*) builds the topology automatically: a ring within each site, and connections between sites through **bridgehead servers**.
- Every change carries a **USN** (update sequence number) and version metadata. In a conflict, the most recent version wins, attribute by attribute.
- The **SYSVOL** folder (scripts, GPOs) is replicated by **DFS-R**.

## Monitoring replication

```powershell
repadmin /replsummary                  # summary: failures and largest delta
repadmin /showrepl * /csv | ConvertFrom-Csv | Where-Object "Number of Failures" -gt 0
repadmin /syncall /AdeP                # force synchronization of every DC
Get-ADReplicationFailure -Target lab.local -Scope Domain
dcdiag /test:replications
```

## Classic incidents

| Symptom | Likely cause |
| --- | --- |
| Error 1722 "The RPC server is unavailable" | Firewall, DNS, DC turned off |
| Error 8606 "Lingering objects" | A DC stayed offline beyond the **tombstone lifetime** (180 days) |
| Kerberos or time error | Clock skew greater than 5 minutes |
| GPOs inconsistent between DCs | SYSVOL DFS-R replication stuck |

## Time, critical for Kerberos

The forest's **PDC emulator** is the time reference. Synchronize it with a reliable external source:

```powershell
w32tm /config /manualpeerlist:"0.pool.ntp.org 1.pool.ntp.org" /syncfromflags:manual /reliable:yes /update
w32tm /query /status
```

> [!TIP]
> If your DCs are VMs, turn off the hypervisor's time synchronization (Hyper-V "Time synchronization", VMware Tools *time sync*) for the PDC emulator. Otherwise, two time sources fight each other.

> [!EXERCISE]
> How do you quickly check that a user created on DC01 has reached DC02?

> [!SOLUTION]
> `Get-ADUser new.user -Server DC02`. Or, more thoroughly: `repadmin /showobjmeta DC02 "CN=New User,OU=…,DC=lab,DC=local"`.
