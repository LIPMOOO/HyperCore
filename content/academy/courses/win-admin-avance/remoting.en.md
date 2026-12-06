# Remote administration

## WinRM and PowerShell Remoting

**Remoting** relies on WinRM: HTTP on port 5985, or HTTPS on port 5986. It is enabled by default on Windows Server. On a client computer:

```powershell
Enable-PSRemoting -Force
```

### One command on several machines

```powershell
Invoke-Command -ComputerName SRV01, SRV02, SRV03 -ScriptBlock {
    Get-Service W3SVC | Select-Object Status
}
```

Commands run **in parallel** (32 machines at a time by default). Each result carries the `PSComputerName` property.

### An interactive session

```powershell
Enter-PSSession -ComputerName SRV01
[SRV01]: PS C:\> Get-Process | Sort-Object CPU -Descending | Select-Object -First 5
[SRV01]: PS C:\> Exit-PSSession
```

### Persistent sessions

```powershell
$s = New-PSSession -ComputerName SRV01, SRV02
Invoke-Command -Session $s -ScriptBlock { $counter = 0 }
Invoke-Command -Session $s -ScriptBlock { ++$counter }   # state is kept
Remove-PSSession $s
```

## Passing variables

The script block runs on the remote machine, where your local variables don't exist:

```powershell
$service = 'Spooler'
Invoke-Command -ComputerName SRV01 -ScriptBlock { Restart-Service $using:service }
```

## Outside a domain: TrustedHosts and HTTPS

Kerberos only works in a domain. For a workgroup server:

```powershell
Set-Item WSMan:\localhost\Client\TrustedHosts -Value "192.168.1.20" -Concatenate
Invoke-Command -ComputerName 192.168.1.20 -Credential (Get-Credential) -ScriptBlock { hostname }
```

> [!WARNING]
> `TrustedHosts` turns off mutual authentication of the server. In production, set up an **HTTPS** listener with a certificate instead.

## OpenSSH, the cross-platform alternative

Windows includes an OpenSSH client and server, which HYPERCORE Studio uses for your sessions and labs:

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service sshd -StartupType Automatic
# Make PowerShell the default shell for SSH sessions
New-ItemProperty -Path "HKLM:\SOFTWARE\OpenSSH" -Name DefaultShell -Value "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe" -PropertyType String -Force
```

PowerShell 7 can even do remoting over SSH: `Enter-PSSession -HostName srv01 -UserName admin`.

## JEA: grant just the rights needed

**Just Enough Administration** creates endpoints that only expose certain commands. For example, a technician who can restart services without being an administrator. It is assembled from a role capability file (`.psrc`) and a session configuration (`.pssc`).

> [!EXERCISE]
> In a single command, retrieve the OS version and uptime of three servers, shown as a table.

> [!SOLUTION]
> ```powershell
> Invoke-Command -ComputerName SRV01,SRV02,SRV03 -ScriptBlock {
>   $os = Get-CimInstance Win32_OperatingSystem
>   [pscustomobject]@{ OS = $os.Caption; Uptime = (Get-Date) - $os.LastBootUpTime }
> } | Select-Object PSComputerName, OS, Uptime | Format-Table
> ```
