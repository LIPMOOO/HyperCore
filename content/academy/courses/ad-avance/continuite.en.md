# Backup, restore and FSMO roles

## What to back up

A DC's **system state** contains the directory (`NTDS.dit`), SYSVOL, the registry and the boot files. Back it up **at least once a day** on at least two DCs.

```powershell
Install-WindowsFeature Windows-Server-Backup
wbadmin start systemstatebackup -backupTarget:E: -quiet
wbadmin get versions
```

> [!WARNING]
> A backup older than the **tombstone lifetime** (180 days by default) must never be restored: it would bring back ghost objects.

## The Active Directory Recycle Bin

Once enabled, it lets you restore a deleted object **with all its attributes** (groups, password…), without stopping the DC:

```powershell
Enable-ADOptionalFeature 'Recycle Bin Feature' -Scope ForestOrConfigurationSet -Target lab.local
Get-ADObject -Filter 'isDeleted -eq $true -and Name -like "*alice*"' -IncludeDeletedObjects
Get-ADObject -Filter 'samAccountName -eq "alice.martin"' -IncludeDeletedObjects | Restore-ADObject
```

## Authoritative or non-authoritative restore

- **Non-authoritative**: you restore a failed DC, then it picks up recent changes from the others. This is the most common case.
- **Authoritative**: you restore deleted objects and force them onto the other DCs (`ntdsutil` › `authoritative restore`). It is only useful when there is no Recycle Bin.

Both are done in **Directory Services Restore Mode** (DSRM), with the DSRM password set during promotion.

## FSMO roles

```powershell
netdom query fsmo
Get-ADForest | Select-Object SchemaMaster, DomainNamingMaster
Get-ADDomain | Select-Object PDCEmulator, RIDMaster, InfrastructureMaster
```

### Transfer (the original DC is online)

```powershell
Move-ADDirectoryServerOperationMasterRole -Identity DC02 -OperationMasterRole PDCEmulator, RIDMaster
```

### Seize (the original DC is permanently lost)

```powershell
Move-ADDirectoryServerOperationMasterRole -Identity DC02 -OperationMasterRole SchemaMaster -Force
```

> [!WARNING]
> After a **seizure**, the former holder must **never** come back on the network. Reinstall it from scratch, after cleaning up its metadata (`ntdsutil metadata cleanup`, or by deleting its computer object in "Sites and Services").

## A minimal recovery plan

1. At least **two DCs** per domain, ideally on different physical hosts.
2. Daily **system state backups**, regularly tested in a lab.
3. The **AD Recycle Bin** enabled.
4. **Documentation**: DSRM password, FSMO role placement, restore procedure.
5. **Monitoring**: scheduled `repadmin /replsummary` and `dcdiag`, with an alert on failure.

> [!EXERCISE]
> An administrator deleted the `Comptabilite` OU and its 40 accounts by mistake. The Recycle Bin is enabled. How do you restore everything?

> [!SOLUTION]
> Restore the OU first, then the objects it contained:
> ```powershell
> Get-ADObject -Filter 'Name -eq "Comptabilite"' -IncludeDeletedObjects | Restore-ADObject
> Get-ADObject -Filter 'lastKnownParent -like "*OU=Comptabilite*"' -IncludeDeletedObjects | Restore-ADObject
> ```
