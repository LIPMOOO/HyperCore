# Sauvegarde, restauration et rôles FSMO

## Ce qu'il faut sauvegarder

L'**état du système** d'un DC contient l'annuaire (`NTDS.dit`), le SYSVOL, le registre et les fichiers de démarrage. Sauvegardez-le **au moins une fois par jour** sur au moins deux DC.

```powershell
Install-WindowsFeature Windows-Server-Backup
wbadmin start systemstatebackup -backupTarget:E: -quiet
wbadmin get versions
```

> [!WARNING]
> Une sauvegarde plus ancienne que la **durée de vie des objets supprimés** (180 jours par défaut) ne doit jamais être restaurée : elle réintroduirait des objets fantômes.

## La corbeille Active Directory

Une fois activée, elle permet de restaurer un objet supprimé **avec tous ses attributs** (groupes, mot de passe…), sans arrêter le DC :

```powershell
Enable-ADOptionalFeature 'Recycle Bin Feature' -Scope ForestOrConfigurationSet -Target lab.local
Get-ADObject -Filter 'isDeleted -eq $true -and Name -like "*alice*"' -IncludeDeletedObjects
Get-ADObject -Filter 'samAccountName -eq "alice.martin"' -IncludeDeletedObjects | Restore-ADObject
```

## Restauration faisant autorité ou non

- **Non autoritaire** : on restaure un DC défaillant, puis il récupère les modifications récentes auprès des autres. C'est le cas le plus courant.
- **Autoritaire** : on restaure des objets supprimés et on les impose aux autres DC (`ntdsutil` › `authoritative restore`). Elle n'est utile qu'en l'absence de corbeille.

Les deux se font en **mode de restauration des services d'annuaire** (DSRM), avec le mot de passe DSRM défini lors de la promotion.

## Les rôles FSMO

```powershell
netdom query fsmo
Get-ADForest | Select-Object SchemaMaster, DomainNamingMaster
Get-ADDomain | Select-Object PDCEmulator, RIDMaster, InfrastructureMaster
```

### Transférer (le DC d'origine est en ligne)

```powershell
Move-ADDirectoryServerOperationMasterRole -Identity DC02 -OperationMasterRole PDCEmulator, RIDMaster
```

### Saisir (le DC d'origine est définitivement perdu)

```powershell
Move-ADDirectoryServerOperationMasterRole -Identity DC02 -OperationMasterRole SchemaMaster -Force
```

> [!WARNING]
> Après une **saisie**, l'ancien détenteur ne doit **jamais** revenir sur le réseau. Réinstallez-le complètement, après avoir nettoyé ses métadonnées (`ntdsutil metadata cleanup`, ou en supprimant son objet ordinateur dans « Sites et services »).

## Un plan de reprise minimal

1. Au moins **deux DC** par domaine, idéalement sur des hôtes physiques différents.
2. Des **sauvegardes d'état du système** quotidiennes, testées régulièrement en lab.
3. La **corbeille AD** activée.
4. La **documentation** : mot de passe DSRM, répartition des rôles FSMO, procédure de restauration.
5. La **surveillance** : `repadmin /replsummary` et `dcdiag` planifiés, avec une alerte en cas d'échec.

> [!EXERCISE]
> Un administrateur a supprimé par erreur l'OU `Comptabilite` et ses 40 comptes. La corbeille est active. Comment tout restaurer ?

> [!SOLUTION]
> Restaurez d'abord l'OU, puis les objets qu'elle contenait :
> ```powershell
> Get-ADObject -Filter 'Name -eq "Comptabilite"' -IncludeDeletedObjects | Restore-ADObject
> Get-ADObject -Filter 'lastKnownParent -like "*OU=Comptabilite*"' -IncludeDeletedObjects | Restore-ADObject
> ```
