# Windows services

A **service** is a program that runs in the background, without anyone signed in: web server, antivirus, printing, updates…

## Startup types

| Type | Behavior |
| --- | --- |
| **Automatic** | Starts with Windows |
| **Automatic (Delayed Start)** | Starts about 2 minutes after boot, to speed boot up |
| **Manual** | Starts when a program or a trigger asks for it |
| **Disabled** | Cannot start |

## The run-as account

Every service runs under an identity:

- **LocalSystem**: the most powerful account on the machine. Keep it for system services.
- **LocalService**: few rights, anonymous network access.
- **NetworkService**: few rights, network access with the computer's identity.
- **Group Managed Service Account (gMSA)**: in a domain, the password is renewed automatically.

> [!WARNING]
> A service running under a named administrator account stops starting as soon as that account's password changes. Prefer the built-in accounts or gMSAs.

## Managing services with PowerShell

```powershell
Get-Service -Name Spooler
Get-Service | Where-Object Status -eq Running

Stop-Service Spooler
Start-Service Spooler
Restart-Service Spooler -Force

Set-Service -Name Spooler -StartupType Manual

# Full details: path, account, description
Get-CimInstance Win32_Service -Filter "Name='Spooler'" | Select-Object Name, StartName, PathName, State
```

## Dependencies

A service can depend on other services. If they don't start, it doesn't start either.

```powershell
(Get-Service Spooler).ServicesDependedOn   # what it needs
(Get-Service RpcSs).DependentServices      # what depends on it
```

## Recovery after a failure

In `services.msc`, the **Recovery** tab defines what to do when a service crashes: restart the service, run a program or restart the computer. From the command line:

```bat
sc.exe failure Spooler reset= 86400 actions= restart/60000/restart/60000//
```

> [!NOTE]
> With `sc.exe`, the space **after** the `=` sign is required. In PowerShell, always type `sc.exe`: `sc` on its own is an alias for `Set-Content`.

> [!EXERCISE]
> List the automatic services that are not running, then show the account each one runs under.

> [!SOLUTION]
> ```powershell
> Get-CimInstance Win32_Service -Filter "StartMode='Auto' AND State<>'Running'" |
>   Select-Object Name, State, StartName
> ```
