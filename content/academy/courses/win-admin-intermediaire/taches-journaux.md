# Tâches planifiées et journaux d'événements

## Le Planificateur de tâches

Une tâche réunit trois éléments :

- un **déclencheur** : à une heure, au démarrage, à l'ouverture de session, sur un événement…
- une **action** : lancer un programme ou un script ;
- des **conditions** : uniquement sur secteur, si l'ordinateur est inactif…

```powershell
$action  = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -File C:\Scripts\sauvegarde.ps1"
$trigger = New-ScheduledTaskTrigger -Daily -At 22:30
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName "Sauvegarde du soir" -Action $action -Trigger $trigger -Settings $settings -User "SYSTEM"

Get-ScheduledTask -TaskName "Sauvegarde du soir" | Get-ScheduledTaskInfo   # dernier résultat
Start-ScheduledTask -TaskName "Sauvegarde du soir"                         # lancer maintenant
```

> [!TIP]
> `-StartWhenAvailable` rattrape une exécution manquée, par exemple quand l'ordinateur était éteint à l'heure prévue.

Le code `LastTaskResult` vaut `0` en cas de succès. `267009` (0x41301) signifie que la tâche est en cours d'exécution.

## L'Observateur d'événements

Les journaux principaux :

| Journal | Contenu |
| --- | --- |
| **Système** | Pilotes, services, démarrages et arrêts |
| **Application** | Événements des logiciels |
| **Sécurité** | Ouvertures de session, accès (si l'audit est activé) |
| **Applications et services** | Journaux détaillés par composant |

Quelques identifiants à connaître :

| ID | Journal | Signification |
| --- | --- | --- |
| 4624 / 4625 | Sécurité | Ouverture de session réussie / échouée |
| 4720 | Sécurité | Compte utilisateur créé |
| 6005 / 6006 | Système | Démarrage / arrêt du journal d'événements |
| 41 | Système | Redémarrage inattendu (coupure, plantage) |
| 7036 | Système | Changement d'état d'un service |

## Interroger les journaux

```powershell
# Les 20 dernières erreurs du journal Système
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 2 } -MaxEvents 20

# Les échecs de connexion des dernières 24 h
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddDays(-1) } |
  Select-Object TimeCreated, @{ n = 'Compte'; e = { $_.Properties[5].Value } }
```

> [!NOTE]
> `-FilterHashtable` filtre côté système : c'est bien plus rapide qu'un `Where-Object` appliqué après coup sur des milliers d'événements.

## Déclencher une tâche sur un événement

Dans le Planificateur, choisissez le déclencheur **Lors d'un événement** pour réagir à un ID précis. Par exemple, envoyer une alerte quand l'événement 4625 se répète.

> [!EXERCISE]
> Comptez les redémarrages inattendus (ID 41) des 30 derniers jours.

> [!SOLUTION]
> ```powershell
> (Get-WinEvent -FilterHashtable @{ LogName='System'; Id=41; StartTime=(Get-Date).AddDays(-30) } -ErrorAction SilentlyContinue).Count
> ```
