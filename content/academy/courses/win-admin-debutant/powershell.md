# Premiers pas avec PowerShell

PowerShell manipule des **objets** et non du texte. C'est ce qui le rend si efficace pour administrer.

## Verbe-Nom : la grammaire des cmdlets

Chaque commande (*cmdlet*) suit le modèle `Verbe-Nom` : `Get-Service`, `Stop-Process`, `New-Item`, `Set-Location`… Les verbes sont normalisés (`Get-Verb` les liste tous).

```powershell
Get-Command -Noun Service      # toutes les commandes qui gèrent des services
Get-Help Get-Service -Examples # exemples d'utilisation
Update-Help                    # télécharge l'aide complète (une fois, en admin)
```

## Le pipeline transporte des objets

```powershell
Get-Service | Where-Object Status -eq 'Running' | Sort-Object DisplayName | Select-Object -First 5 Name, DisplayName
```

Chaque `|` transmet des **objets** complets à la commande suivante. `Get-Member` montre leurs propriétés et méthodes :

```powershell
Get-Process | Get-Member
(Get-Process -Name explorer).StartTime
```

## Les commandes indispensables

| Besoin | Commande |
| --- | --- |
| Filtrer | `Where-Object` (alias `?`) |
| Choisir des propriétés | `Select-Object` |
| Trier | `Sort-Object` |
| Compter, faire des statistiques | `Measure-Object` |
| Boucler | `ForEach-Object` (alias `%`) |
| Exporter | `Export-Csv`, `ConvertTo-Json`, `Out-File` |
| Afficher | `Format-Table`, `Format-List` |

> [!WARNING]
> Les commandes `Format-*` doivent toujours venir **en dernier** dans un pipeline. Après elles, les objets ne sont plus que du texte mis en forme.

## Variables et chaînes

```powershell
$seuil = 200MB
$gros = Get-Process | Where-Object WorkingSet -gt $seuil
"Il y a $($gros.Count) processus au-dessus de $($seuil / 1MB) Mo"
```

## La stratégie d'exécution

Par défaut, Windows bloque l'exécution des scripts `.ps1`. Pour vos propres scripts :

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

`RemoteSigned` autorise vos scripts locaux, mais exige une signature pour ceux qui viennent d'Internet.

> [!EXERCISE]
> Exportez dans `C:\Temp\services.csv` le nom et le type de démarrage des services **automatiques** qui sont **arrêtés**.

> [!SOLUTION]
> ```powershell
> Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped' } |
>   Select-Object Name, StartType |
>   Export-Csv C:\Temp\services.csv -NoTypeInformation -Encoding UTF8
> ```
