# Robust, reusable scripts

A good administration script can be re-run safely, reports its errors clearly and is used like a real cmdlet.

## Advanced functions

```powershell
function Get-DiskSpace {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipeline)]
        [string[]] $ComputerName = $env:COMPUTERNAME,

        [ValidateRange(1, 99)]
        [int] $ThresholdPercent = 15
    )
    process {
        foreach ($pc in $ComputerName) {
            Get-CimInstance Win32_LogicalDisk -ComputerName $pc -Filter "DriveType=3" | ForEach-Object {
                $free = [math]::Round($_.FreeSpace / $_.Size * 100, 1)
                [pscustomobject]@{
                    Computer = $pc
                    Drive    = $_.DeviceID
                    FreePct  = $free
                    Alert    = $free -lt $ThresholdPercent
                }
            }
        }
    }
}

'SRV01','SRV02' | Get-DiskSpace -ThresholdPercent 10 | Where-Object Alert
```

`[CmdletBinding()]` gives you `-Verbose`, `-ErrorAction` and `-WhatIf` (with `SupportsShouldProcess`) for free. `Validate*` attributes reject bad values before anything runs.

> [!TIP]
> Always return **objects** (`[pscustomobject]`), never text. Whoever calls your function can then sort, filter or export them.

## Handling errors

PowerShell distinguishes **non-terminating** errors, where the script carries on, from **terminating** errors. Only the latter are caught by `try/catch`:

```powershell
try {
    Get-Item C:\Missing -ErrorAction Stop
    Copy-Item C:\Source\* D:\Target -Recurse -ErrorAction Stop
}
catch [System.Management.Automation.ItemNotFoundException] {
    Write-Warning "File not found: $($_.TargetObject)"
}
catch {
    Write-Error "Unexpected failure: $_"
    exit 1
}
finally {
    Write-Verbose "Cleanup done"
}
```

> [!WARNING]
> Without `-ErrorAction Stop`, an error inside a `try` is simply displayed, and the `catch` does not fire.

## -WhatIf and -Confirm

```powershell
function Remove-OldLogs {
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
    param([string] $Path, [int] $Days = 30)
    Get-ChildItem $Path -Filter *.log | Where-Object LastWriteTime -lt (Get-Date).AddDays(-$Days) | ForEach-Object {
        if ($PSCmdlet.ShouldProcess($_.FullName, 'Delete')) { Remove-Item $_.FullName }
    }
}
Remove-OldLogs -Path D:\Logs -WhatIf   # dry run, nothing is deleted
```

## Logging and transcripts

```powershell
Start-Transcript -Path "C:\Logs\$(Get-Date -Format yyyyMMdd-HHmm)-maintenance.txt"
# ... actions ...
Stop-Transcript
```

## Packaging as a module

Put your functions in a `MyTools.psm1` file, in a folder of the same name under `$env:PSModulePath`. `Import-Module MyTools` loads them, and `Export-ModuleMember` chooses what is made public.

> [!EXERCISE]
> Write a `Test-Port` function that takes `-ComputerName` and `-Port`, accepts names from the pipeline and returns an object with `Computer`, `Port` and `Open`.

> [!SOLUTION]
> ```powershell
> function Test-Port {
>   [CmdletBinding()]
>   param([Parameter(ValueFromPipeline, Mandatory)][string] $ComputerName, [int] $Port = 3389)
>   process {
>     $r = Test-NetConnection $ComputerName -Port $Port -WarningAction SilentlyContinue
>     [pscustomobject]@{ Computer = $ComputerName; Port = $Port; Open = $r.TcpTestSucceeded }
>   }
> }
> ```
