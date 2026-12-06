# Les services Windows

Un **service** est un programme qui tourne en arrière-plan, sans session ouverte : serveur web, antivirus, impression, mises à jour…

## Les types de démarrage

| Type | Comportement |
| --- | --- |
| **Automatique** | Démarre avec Windows |
| **Automatique (début différé)** | Démarre environ 2 minutes après le démarrage, pour l'accélérer |
| **Manuel** | Démarre à la demande d'un programme ou d'un déclencheur |
| **Désactivé** | Ne peut pas démarrer |

## Le compte d'exécution

Chaque service s'exécute sous une identité :

- **LocalSystem** : le compte le plus puissant de la machine. À réserver aux services du système.
- **LocalService** : peu de droits, accès anonyme au réseau.
- **NetworkService** : peu de droits, accès au réseau avec l'identité de l'ordinateur.
- **Compte de service géré (gMSA)** : en domaine, le mot de passe est renouvelé automatiquement.

> [!WARNING]
> Un service qui tourne sous un compte administrateur nominatif cessera de démarrer dès que le mot de passe de ce compte changera. Préférez les comptes intégrés ou les gMSA.

## Gérer les services avec PowerShell

```powershell
Get-Service -Name Spooler
Get-Service | Where-Object Status -eq Running

Stop-Service Spooler
Start-Service Spooler
Restart-Service Spooler -Force

Set-Service -Name Spooler -StartupType Manual

# Détails complets : chemin, compte, description
Get-CimInstance Win32_Service -Filter "Name='Spooler'" | Select-Object Name, StartName, PathName, State
```

## Les dépendances

Un service peut dépendre d'autres services. S'ils ne démarrent pas, il ne démarre pas non plus.

```powershell
(Get-Service Spooler).ServicesDependedOn   # ce dont il a besoin
(Get-Service RpcSs).DependentServices      # ce qui dépend de lui
```

## La récupération en cas d'échec

Dans `services.msc`, l'onglet **Récupération** définit l'action à mener quand un service plante : redémarrer le service, lancer un programme ou redémarrer l'ordinateur. En ligne de commande :

```bat
sc.exe failure Spooler reset= 86400 actions= restart/60000/restart/60000//
```

> [!NOTE]
> Avec `sc.exe`, l'espace **après** le signe `=` est obligatoire. Dans PowerShell, tapez toujours `sc.exe` : `sc` seul est un alias de `Set-Content`.

> [!EXERCISE]
> Listez les services en démarrage automatique qui ne sont pas démarrés, puis affichez le compte sous lequel chacun s'exécute.

> [!SOLUTION]
> ```powershell
> Get-CimInstance Win32_Service -Filter "StartMode='Auto' AND State<>'Running'" |
>   Select-Object Name, State, StartName
> ```
