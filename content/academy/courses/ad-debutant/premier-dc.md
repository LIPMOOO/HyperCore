# Installer un premier contrôleur de domaine

## Les prérequis

1. **Nom définitif** du serveur, par exemple `DC01`.
2. **Adresse IP fixe**.
3. **DNS** pointant vers lui-même (`127.0.0.1`), plus un second DC une fois installé.
4. **Nom de domaine** : utilisez un sous-domaine d'un nom que vous possédez (`ad.mondomaine.fr`) ou, en lab uniquement, un suffixe privé (`lab.local`).

> [!WARNING]
> Ne nommez jamais un domaine de production avec un suffixe public que vous ne possédez pas. Évitez aussi le domaine racine de votre site web, sinon le DNS interne masquera votre site.

## L'installation pas à pas

```powershell
# 1. Le rôle
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools

# 2. Test des prérequis (optionnel)
Test-ADDSForestInstallation -DomainName lab.local -InstallDns

# 3. Création de la forêt (redémarrage automatique)
Install-ADDSForest `
  -DomainName "lab.local" `
  -DomainNetbiosName "LAB" `
  -ForestMode "WinThreshold" -DomainMode "WinThreshold" `
  -InstallDns `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "Mot de passe DSRM")
```

Le mot de passe **DSRM** (*Directory Services Restore Mode*) sert à restaurer l'annuaire. Conservez-le précieusement.

## Vérifier l'installation

```powershell
Get-ADDomain | Select-Object DNSRoot, NetBIOSName, PDCEmulator
Get-ADDomainController
Get-Service adws, dns, kdc, netlogon
dcdiag /q                         # n'affiche que les erreurs
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.lab.local
```

## Joindre un poste au domaine

Sur le poste, réglez d'abord le DNS sur l'adresse du DC, puis :

```powershell
Add-Computer -DomainName lab.local -Credential LAB\Administrateur -Restart
```

## Ajouter un second contrôleur de domaine

Sur un deuxième serveur, déjà membre du domaine :

```powershell
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools
Install-ADDSDomainController -DomainName lab.local -InstallDns -Credential (Get-Credential LAB\Administrateur) `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString)
```

> [!TIP]
> Avec HYPERCORE Studio, prenez un **instantané** de vos VM avant la promotion. Vous pourrez recommencer le lab en quelques secondes. N'utilisez jamais d'instantanés pour « sauvegarder » un DC en production : leur restauration provoque des incohérences de réplication.

> [!EXERCISE]
> Après la promotion, comment vérifier que le poste client trouve bien le domaine ?

> [!SOLUTION]
> Sur le client : `nltest /dsgetdc:lab.local` doit renvoyer le nom du DC. `Resolve-DnsName lab.local` doit renvoyer son adresse IP.
