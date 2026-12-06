# Des scripts robustes et réutilisables

Un bon script d'administration se relance sans danger, signale clairement ses erreurs et s'utilise comme une vraie cmdlet.

## Les fonctions avancées

```powershell
function Get-EspaceDisque {
    [CmdletBinding()]
    param(
        [Parameter(ValueFromPipeline)]
        [string[]] $ComputerName = $env:COMPUTERNAME,

        [ValidateRange(1, 99)]
        [int] $SeuilPourcent = 15
    )
    process {
        foreach ($pc in $ComputerName) {
            Get-CimInstance Win32_LogicalDisk -ComputerName $pc -Filter "DriveType=3" | ForEach-Object {
                $libre = [math]::Round($_.FreeSpace / $_.Size * 100, 1)
                [pscustomobject]@{
                    Ordinateur = $pc
                    Lecteur    = $_.DeviceID
                    LibrePct   = $libre
                    Alerte     = $libre -lt $SeuilPourcent
                }
            }
        }
    }
}

'SRV01','SRV02' | Get-EspaceDisque -SeuilPourcent 10 | Where-Object Alerte
```

`[CmdletBinding()]` donne gratuitement `-Verbose`, `-ErrorAction` et `-WhatIf` (avec `SupportsShouldProcess`). Les attributs `Validate*` refusent les mauvaises valeurs avant toute exécution.

> [!TIP]
> Renvoyez toujours des **objets** (`[pscustomobject]`), jamais du texte. Celui qui appelle votre fonction peut alors les trier, les filtrer ou les exporter.

## Gérer les erreurs

PowerShell distingue les erreurs **non bloquantes**, où le script continue, des erreurs **bloquantes**. Seules les secondes sont capturées par `try/catch` :

```powershell
try {
    Get-Item C:\Inexistant -ErrorAction Stop
    Copy-Item C:\Source\* D:\Cible -Recurse -ErrorAction Stop
}
catch [System.Management.Automation.ItemNotFoundException] {
    Write-Warning "Fichier introuvable : $($_.TargetObject)"
}
catch {
    Write-Error "Échec inattendu : $_"
    exit 1
}
finally {
    Write-Verbose "Nettoyage terminé"
}
```

> [!WARNING]
> Sans `-ErrorAction Stop`, une erreur dans un `try` est simplement affichée, et le `catch` ne se déclenche pas.

## -WhatIf et -Confirm

```powershell
function Remove-VieuxJournaux {
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
    param([string] $Chemin, [int] $Jours = 30)
    Get-ChildItem $Chemin -Filter *.log | Where-Object LastWriteTime -lt (Get-Date).AddDays(-$Jours) | ForEach-Object {
        if ($PSCmdlet.ShouldProcess($_.FullName, 'Supprimer')) { Remove-Item $_.FullName }
    }
}
Remove-VieuxJournaux -Chemin D:\Logs -WhatIf   # simulation, rien n'est supprimé
```

## Journaliser et transcrire

```powershell
Start-Transcript -Path "C:\Logs\$(Get-Date -Format yyyyMMdd-HHmm)-maintenance.txt"
# ... actions ...
Stop-Transcript
```

## Organiser en module

Placez vos fonctions dans un fichier `MesOutils.psm1`, dans un dossier du même nom sous `$env:PSModulePath`. `Import-Module MesOutils` les charge, et la commande `Export-ModuleMember` choisit ce qui est rendu public.

> [!EXERCISE]
> Écrivez une fonction `Test-Port` qui prend `-ComputerName` et `-Port`, accepte des noms par le pipeline et renvoie un objet avec `Ordinateur`, `Port` et `Ouvert`.

> [!SOLUTION]
> ```powershell
> function Test-Port {
>   [CmdletBinding()]
>   param([Parameter(ValueFromPipeline, Mandatory)][string] $ComputerName, [int] $Port = 3389)
>   process {
>     $r = Test-NetConnection $ComputerName -Port $Port -WarningAction SilentlyContinue
>     [pscustomobject]@{ Ordinateur = $ComputerName; Port = $Port; Ouvert = $r.TcpTestSucceeded }
>   }
> }
> ```
