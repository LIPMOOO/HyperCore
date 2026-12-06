# Durcir un système Windows

Durcir un système, c'est **réduire sa surface d'attaque** : moins de services, moins de droits, plus de traçabilité.

## Le pare-feu Windows

Il existe trois profils : **Domaine**, **Privé** et **Public**. Une règle s'applique à un ou plusieurs profils.

```powershell
Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction

# Autoriser le RDP depuis un seul sous-réseau d'administration
New-NetFirewallRule -DisplayName "RDP-Admin" -Direction Inbound -Protocol TCP -LocalPort 3389 `
  -RemoteAddress 10.0.10.0/24 -Action Allow -Profile Domain

# Désactiver la règle RDP générique
Disable-NetFirewallRule -DisplayGroup "Bureau à distance"
```

> [!TIP]
> Le nom des groupes de règles dépend de la langue. En script, ciblez les règles par leur `Name` interne, par exemple `RemoteDesktop-UserMode-In-TCP`.

## Microsoft Defender

```powershell
Get-MpComputerStatus | Select-Object AMServiceEnabled, RealTimeProtectionEnabled, AntivirusSignatureAge
Update-MpSignature
Start-MpScan -ScanType QuickScan

# Réduction de la surface d'attaque : bloquer le vol d'identifiants dans LSASS
Add-MpPreference -AttackSurfaceReductionRules_Ids 9e6c4e1f-7d60-472f-ba1a-a39ef669e4b2 -AttackSurfaceReductionRules_Actions Enabled
```

## Protocoles et services obsolètes

| Élément | Risque | Action |
| --- | --- | --- |
| SMBv1 | Ver WannaCry, pas de chiffrement | `Set-SmbServerConfiguration -EnableSMB1Protocol $false` |
| LLMNR / NetBIOS | Vol de hachages (Responder) | Désactiver par GPO |
| NTLMv1 | Hachages faciles à casser | Niveau d'authentification LAN Manager = 5 |
| Services inutiles | Surface d'attaque | `Set-Service -StartupType Disabled` |

## BitLocker

Le chiffrement du disque protège les données en cas de vol de la machine ou des disques.

```powershell
Get-BitLockerVolume
Enable-BitLocker -MountPoint C: -EncryptionMethod XtsAes256 -TpmProtector
Add-BitLockerKeyProtector -MountPoint C: -RecoveryPasswordProtector
(Get-BitLockerVolume C:).KeyProtector   # notez la clé de récupération en lieu sûr
```

> [!WARNING]
> Sans clé de récupération sauvegardée (dans Active Directory, Entra ID ou un coffre), un changement de carte mère peut rendre les données **définitivement** inaccessibles.

## Comptes et stratégies

- Renommez ou désactivez le compte **Administrateur** intégré, et utilisez des comptes nominatifs.
- Déployez **LAPS** : un mot de passe administrateur local unique par machine, renouvelé automatiquement.
- Activez l'**audit** des connexions et des changements de comptes (stratégie d'audit avancée).
- Appliquez les **bases de référence de sécurité** de Microsoft (Security Compliance Toolkit).

> [!EXERCISE]
> Listez les règles de pare-feu **entrantes activées** qui autorisent n'importe quelle adresse distante.

> [!SOLUTION]
> ```powershell
> Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow |
>   Where-Object { ($_ | Get-NetFirewallAddressFilter).RemoteAddress -contains 'Any' } |
>   Select-Object DisplayName, Profile
> ```
