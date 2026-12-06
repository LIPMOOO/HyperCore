# Hardening a Windows system

Hardening a system means **reducing its attack surface**: fewer services, fewer rights, more traceability.

## Windows Firewall

There are three profiles: **Domain**, **Private** and **Public**. A rule applies to one or more profiles.

```powershell
Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction

# Allow RDP from a single administration subnet only
New-NetFirewallRule -DisplayName "RDP-Admin" -Direction Inbound -Protocol TCP -LocalPort 3389 `
  -RemoteAddress 10.0.10.0/24 -Action Allow -Profile Domain

# Disable the generic RDP rule
Disable-NetFirewallRule -DisplayGroup "Remote Desktop"
```

> [!TIP]
> Rule group names depend on the system language. In scripts, target rules by their internal `Name`, for example `RemoteDesktop-UserMode-In-TCP`.

## Microsoft Defender

```powershell
Get-MpComputerStatus | Select-Object AMServiceEnabled, RealTimeProtectionEnabled, AntivirusSignatureAge
Update-MpSignature
Start-MpScan -ScanType QuickScan

# Attack surface reduction: block credential theft from LSASS
Add-MpPreference -AttackSurfaceReductionRules_Ids 9e6c4e1f-7d60-472f-ba1a-a39ef669e4b2 -AttackSurfaceReductionRules_Actions Enabled
```

## Obsolete protocols and services

| Item | Risk | Action |
| --- | --- | --- |
| SMBv1 | WannaCry worm, no encryption | `Set-SmbServerConfiguration -EnableSMB1Protocol $false` |
| LLMNR / NetBIOS | Hash theft (Responder) | Disable through GPO |
| NTLMv1 | Hashes that are easy to crack | LAN Manager authentication level = 5 |
| Unneeded services | Attack surface | `Set-Service -StartupType Disabled` |

## BitLocker

Disk encryption protects data if the machine or its disks are stolen.

```powershell
Get-BitLockerVolume
Enable-BitLocker -MountPoint C: -EncryptionMethod XtsAes256 -TpmProtector
Add-BitLockerKeyProtector -MountPoint C: -RecoveryPasswordProtector
(Get-BitLockerVolume C:).KeyProtector   # store the recovery key somewhere safe
```

> [!WARNING]
> Without a backed-up recovery key (in Active Directory, Entra ID or a vault), replacing the motherboard can make the data **permanently** unreadable.

## Accounts and policies

- Rename or disable the built-in **Administrator** account, and use named accounts.
- Deploy **LAPS**: a unique local administrator password per machine, renewed automatically.
- Enable **auditing** of sign-ins and account changes (advanced audit policy).
- Apply Microsoft's **security baselines** (Security Compliance Toolkit).

> [!EXERCISE]
> List the **enabled inbound** firewall rules that allow any remote address.

> [!SOLUTION]
> ```powershell
> Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow |
>   Where-Object { ($_ | Get-NetFirewallAddressFilter).RemoteAddress -contains 'Any' } |
>   Select-Object DisplayName, Profile
> ```
