# Administration à distance

## WinRM et PowerShell Remoting

Le **remoting** s'appuie sur WinRM : HTTP sur le port 5985, ou HTTPS sur le port 5986. Il est activé par défaut sur Windows Server. Sur un poste client :

```powershell
Enable-PSRemoting -Force
```

### Une commande sur plusieurs machines

```powershell
Invoke-Command -ComputerName SRV01, SRV02, SRV03 -ScriptBlock {
    Get-Service W3SVC | Select-Object Status
}
```

Les commandes s'exécutent **en parallèle** (32 machines à la fois par défaut). Chaque résultat porte la propriété `PSComputerName`.

### Une session interactive

```powershell
Enter-PSSession -ComputerName SRV01
[SRV01]: PS C:\> Get-Process | Sort-Object CPU -Descending | Select-Object -First 5
[SRV01]: PS C:\> Exit-PSSession
```

### Des sessions persistantes

```powershell
$s = New-PSSession -ComputerName SRV01, SRV02
Invoke-Command -Session $s -ScriptBlock { $compteur = 0 }
Invoke-Command -Session $s -ScriptBlock { ++$compteur }   # l'état est conservé
Remove-PSSession $s
```

## Transmettre des variables

Le bloc de script s'exécute sur la machine distante, où vos variables locales n'existent pas :

```powershell
$service = 'Spooler'
Invoke-Command -ComputerName SRV01 -ScriptBlock { Restart-Service $using:service }
```

## Hors domaine : TrustedHosts et HTTPS

Kerberos n'est utilisable qu'en domaine. Pour un serveur en groupe de travail :

```powershell
Set-Item WSMan:\localhost\Client\TrustedHosts -Value "192.168.1.20" -Concatenate
Invoke-Command -ComputerName 192.168.1.20 -Credential (Get-Credential) -ScriptBlock { hostname }
```

> [!WARNING]
> `TrustedHosts` désactive l'authentification mutuelle du serveur. En production, configurez plutôt un écouteur **HTTPS** avec un certificat.

## OpenSSH, l'alternative multiplateforme

Windows intègre un client et un serveur OpenSSH, ce que HYPERCORE Studio utilise pour vos sessions et vos labs :

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service sshd -StartupType Automatic
# Faire de PowerShell le shell par défaut des sessions SSH
New-ItemProperty -Path "HKLM:\SOFTWARE\OpenSSH" -Name DefaultShell -Value "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe" -PropertyType String -Force
```

PowerShell 7 sait même faire du remoting par SSH : `Enter-PSSession -HostName srv01 -UserName admin`.

## JEA : donner juste les droits nécessaires

**Just Enough Administration** crée des points de terminaison qui n'exposent que certaines commandes. Par exemple, un technicien qui peut redémarrer des services sans être administrateur. On l'assemble avec un fichier de capacités de rôle (`.psrc`) et une configuration de session (`.pssc`).

> [!EXERCISE]
> Récupérez, en une seule commande, la version de l'OS et l'uptime de trois serveurs, présentés dans un tableau.

> [!SOLUTION]
> ```powershell
> Invoke-Command -ComputerName SRV01,SRV02,SRV03 -ScriptBlock {
>   $os = Get-CimInstance Win32_OperatingSystem
>   [pscustomobject]@{ OS = $os.Caption; Uptime = (Get-Date) - $os.LastBootUpTime }
> } | Select-Object PSComputerName, OS, Uptime | Format-Table
> ```
