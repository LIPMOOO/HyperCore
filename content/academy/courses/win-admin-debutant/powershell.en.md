# Getting started with PowerShell

PowerShell handles **objects**, not text. That is what makes it so effective for administration.

## Verb-Noun: the grammar of cmdlets

Every command (*cmdlet*) follows the `Verb-Noun` pattern: `Get-Service`, `Stop-Process`, `New-Item`, `Set-Location`… Verbs are standardized (`Get-Verb` lists them all).

```powershell
Get-Command -Noun Service      # every command that manages services
Get-Help Get-Service -Examples # usage examples
Update-Help                    # downloads the full help (once, as admin)
```

## The pipeline carries objects

```powershell
Get-Service | Where-Object Status -eq 'Running' | Sort-Object DisplayName | Select-Object -First 5 Name, DisplayName
```

Each `|` passes complete **objects** to the next command. `Get-Member` shows their properties and methods:

```powershell
Get-Process | Get-Member
(Get-Process -Name explorer).StartTime
```

## Essential commands

| Need | Command |
| --- | --- |
| Filter | `Where-Object` (alias `?`) |
| Pick properties | `Select-Object` |
| Sort | `Sort-Object` |
| Count, compute statistics | `Measure-Object` |
| Loop | `ForEach-Object` (alias `%`) |
| Export | `Export-Csv`, `ConvertTo-Json`, `Out-File` |
| Display | `Format-Table`, `Format-List` |

> [!WARNING]
> `Format-*` commands must always come **last** in a pipeline. After them, the objects are nothing more than formatted text.

## Variables and strings

```powershell
$threshold = 200MB
$big = Get-Process | Where-Object WorkingSet -gt $threshold
"There are $($big.Count) processes above $($threshold / 1MB) MB"
```

## Execution policy

By default, Windows blocks `.ps1` scripts from running. For your own scripts:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

`RemoteSigned` allows your local scripts, but requires a signature for those downloaded from the Internet.

> [!EXERCISE]
> Export to `C:\Temp\services.csv` the name and startup type of **automatic** services that are **stopped**.

> [!SOLUTION]
> ```powershell
> Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped' } |
>   Select-Object Name, StartType |
>   Export-Csv C:\Temp\services.csv -NoTypeInformation -Encoding UTF8
> ```
