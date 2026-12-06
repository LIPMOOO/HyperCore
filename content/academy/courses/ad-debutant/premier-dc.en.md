# Installing a first domain controller

## Prerequisites

1. The server's **final name**, for example `DC01`.
2. A **static IP address**.
3. **DNS** pointing to itself (`127.0.0.1`), plus a second DC once installed.
4. A **domain name**: use a subdomain of a name you own (`ad.mydomain.com`) or, in a lab only, a private suffix (`lab.local`).

> [!WARNING]
> Never name a production domain with a public suffix you don't own. Also avoid your website's root domain, otherwise internal DNS will hide your site.

## Step-by-step installation

```powershell
# 1. The role
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools

# 2. Prerequisite check (optional)
Test-ADDSForestInstallation -DomainName lab.local -InstallDns

# 3. Create the forest (automatic restart)
Install-ADDSForest `
  -DomainName "lab.local" `
  -DomainNetbiosName "LAB" `
  -ForestMode "WinThreshold" -DomainMode "WinThreshold" `
  -InstallDns `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "DSRM password")
```

The **DSRM** (*Directory Services Restore Mode*) password is used to restore the directory. Keep it safe.

## Checking the installation

```powershell
Get-ADDomain | Select-Object DNSRoot, NetBIOSName, PDCEmulator
Get-ADDomainController
Get-Service adws, dns, kdc, netlogon
dcdiag /q                         # only shows errors
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.lab.local
```

## Joining a computer to the domain

On the computer, first set DNS to the DC's address, then:

```powershell
Add-Computer -DomainName lab.local -Credential LAB\Administrator -Restart
```

## Adding a second domain controller

On a second server that is already a domain member:

```powershell
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools
Install-ADDSDomainController -DomainName lab.local -InstallDns -Credential (Get-Credential LAB\Administrator) `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString)
```

> [!TIP]
> With HYPERCORE Studio, take a **snapshot** of your VMs before the promotion. You can then restart the lab in a few seconds. Never use snapshots to "back up" a production DC: restoring them causes replication inconsistencies.

> [!EXERCISE]
> After the promotion, how do you check that the client computer really finds the domain?

> [!SOLUTION]
> On the client: `nltest /dsgetdc:lab.local` must return the DC's name. `Resolve-DnsName lab.local` must return its IP address.
