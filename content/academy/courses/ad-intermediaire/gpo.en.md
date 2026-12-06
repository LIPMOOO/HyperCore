# Group Policy (GPO)

A **GPO** is a set of settings applied automatically to the computers and users of a site, a domain or an OU.

## Computer configuration and user configuration

- **Computer Configuration**: applied at startup and roughly every 90 minutes. It covers security, software, startup scripts and the firewall.
- **User Configuration**: applied at sign-in. It covers the desktop, network drives, restrictions and logon scripts.

Each part contains **policies** (enforced, locked settings) and **preferences** (initial values the user can change: drives, shortcuts, registry…).

## Processing order: LSDOU

1. **L**ocal
2. **S**ite
3. **D**omain
4. **OU** (from the highest to the closest to the object)

The **last one applied wins** in a conflict. Two options change this order:

- **Block Inheritance**, on an OU: GPOs from higher levels no longer flow down.
- **Enforced**, on a link: the GPO overrides blocks and wins conflicts.

> [!WARNING]
> Use blocking and enforcement sparingly. They quickly make the result unpredictable for the colleague who takes over the infrastructure.

## Filtering

- **Security filtering**: the GPO only applies to the members of a group. Keep the **Read** right for *Authenticated Users*, otherwise the GPO can no longer be read.
- **WMI filter**: for example, only on laptops, or on a given OS version.

## A few classic GPOs

| Need | Location |
| --- | --- |
| Network drive `S:` | User › Preferences › Windows Settings › Drive Maps |
| Password policy | Computer › Policies › Windows Settings › Security Settings › Account Policies (domain GPO) |
| Enforced wallpaper | User › Policies › Administrative Templates › Desktop › Desktop |
| Block USB storage | Computer › Policies › Administrative Templates › System › Removable Storage Access |
| Deploy `.msi` software | Computer › Policies › Software Settings › Software installation |

## Creating and linking in PowerShell

```powershell
$gpo = New-GPO -Name "Workstations - Screen saver"
Set-GPRegistryValue -Name $gpo.DisplayName -Key "HKCU\Software\Policies\Microsoft\Windows\Control Panel\Desktop" `
  -ValueName ScreenSaveTimeOut -Type String -Value 600
New-GPLink -Name $gpo.DisplayName -Target "OU=Users,OU=Company,DC=lab,DC=local"
```

## Troubleshooting

```powershell
gpupdate /force            # apply immediately
gpresult /r                # GPOs applied and filtered for the session
gpresult /h report.html    # detailed report
Get-GPResultantSetOfPolicy -ReportType Html -Path rsop.html
```

> [!TIP]
> The **Group Policy Management** console also offers **Modeling** (simulate the result for a user and a computer) and **Results** (what actually happened on a machine).

> [!EXERCISE]
> A GPO linked to the `Workstations` OU does not apply to `PC-07`. Name three possible causes.

> [!SOLUTION]
> The computer is not in the OU (or is in `CN=Computers`). Security filtering or a WMI filter excludes it. The settings are in the **User** part while the OU contains computers. Other leads: blocked inheritance, incomplete SYSVOL replication, or a computer that can't reach the DC (DNS). `gpresult /r` on the computer settles it.
