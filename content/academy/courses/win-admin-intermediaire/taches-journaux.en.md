# Scheduled tasks and event logs

## Task Scheduler

A task brings together three things:

- a **trigger**: at a given time, at startup, at sign-in, on an event…
- an **action**: run a program or a script;
- **conditions**: only on AC power, if the computer is idle…

```powershell
$action  = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -File C:\Scripts\backup.ps1"
$trigger = New-ScheduledTaskTrigger -Daily -At 22:30
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName "Nightly backup" -Action $action -Trigger $trigger -Settings $settings -User "SYSTEM"

Get-ScheduledTask -TaskName "Nightly backup" | Get-ScheduledTaskInfo   # last result
Start-ScheduledTask -TaskName "Nightly backup"                         # run now
```

> [!TIP]
> `-StartWhenAvailable` catches up on a missed run, for example when the computer was off at the scheduled time.

The `LastTaskResult` code is `0` on success. `267009` (0x41301) means the task is currently running.

## Event Viewer

The main logs:

| Log | Content |
| --- | --- |
| **System** | Drivers, services, startups and shutdowns |
| **Application** | Software events |
| **Security** | Sign-ins, access (if auditing is enabled) |
| **Applications and Services** | Detailed per-component logs |

A few IDs worth knowing:

| ID | Log | Meaning |
| --- | --- | --- |
| 4624 / 4625 | Security | Successful / failed sign-in |
| 4720 | Security | User account created |
| 6005 / 6006 | System | Event log started / stopped |
| 41 | System | Unexpected restart (power loss, crash) |
| 7036 | System | Service state change |

## Querying the logs

```powershell
# The last 20 errors in the System log
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 2 } -MaxEvents 20

# Failed sign-ins over the last 24 h
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddDays(-1) } |
  Select-Object TimeCreated, @{ n = 'Account'; e = { $_.Properties[5].Value } }
```

> [!NOTE]
> `-FilterHashtable` filters on the system side: it is much faster than a `Where-Object` applied afterwards to thousands of events.

## Triggering a task on an event

In Task Scheduler, choose the **On an event** trigger to react to a specific ID. For example, send an alert when event 4625 keeps repeating.

> [!EXERCISE]
> Count the unexpected restarts (ID 41) over the last 30 days.

> [!SOLUTION]
> ```powershell
> (Get-WinEvent -FilterHashtable @{ LogName='System'; Id=41; StartTime=(Get-Date).AddDays(-30) } -ErrorAction SilentlyContinue).Count
> ```
