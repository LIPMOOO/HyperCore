# Rôles et fonctionnalités de Windows Server

Windows Server s'installe nu. On lui ajoute ensuite des **rôles** (ce que le serveur fournit au réseau) et des **fonctionnalités** (des outils qui aident le système).

## Les éditions et les options d'installation

| Option | Description | Quand la choisir |
| --- | --- | --- |
| **Expérience de bureau** | Interface graphique complète | Apprentissage, serveurs d'applications avec interface |
| **Server Core** | Sans interface graphique, administré à distance | Production : moins de mises à jour, moins d'attaques |

L'édition **Standard** donne droit à 2 machines virtuelles Windows Server, l'édition **Datacenter** à un nombre illimité.

> [!TIP]
> En lab, un Server Core de 2 Go de RAM suffit pour un contrôleur de domaine. Administrez-le depuis votre poste avec les outils RSAT ou **Windows Admin Center**.

## Les principaux rôles

| Rôle | Nom PowerShell | Fonction |
| --- | --- | --- |
| Services AD DS | `AD-Domain-Services` | Annuaire, authentification |
| Serveur DNS | `DNS` | Résolution de noms |
| Serveur DHCP | `DHCP` | Attribution d'adresses IP |
| Services de fichiers | `FS-FileServer` | Partages, quotas, DFS |
| Serveur web (IIS) | `Web-Server` | Sites et applications web |
| Hyper-V | `Hyper-V` | Virtualisation |
| Services Bureau à distance | `RDS-RD-Server` | Sessions d'applications |
| Services de certificats | `AD-Certificate` | Autorité de certification (PKI) |

## Ajouter un rôle

Avec le **Gestionnaire de serveur** : **Gérer › Ajouter des rôles et fonctionnalités**. En PowerShell :

```powershell
Get-WindowsFeature | Where-Object Installed            # ce qui est installé
Get-WindowsFeature *DNS*                               # rechercher
Install-WindowsFeature DNS -IncludeManagementTools     # installer, avec la console
Uninstall-WindowsFeature Web-Server -Remove            # désinstaller et supprimer les binaires
```

## Gérer plusieurs serveurs

Le Gestionnaire de serveur peut piloter un **pool de serveurs** : **Gérer › Ajouter des serveurs**. Un seul tableau de bord montre l'état des services, les événements et les rôles de chacun.

## Nommer et préparer un serveur

Avant d'installer un rôle :

```powershell
Rename-Computer -NewName SRV-FICHIERS -Restart
Set-TimeZone -Id "Romance Standard Time"
sconfig    # menu texte de configuration (pratique sur Server Core)
```

> [!NOTE]
> Changez le nom du serveur **avant** de le joindre au domaine ou de le promouvoir. Renommer un contrôleur de domaine est possible, mais délicat.

> [!EXERCISE]
> Listez toutes les fonctionnalités installées dont le nom commence par `RSAT`.

> [!SOLUTION]
> ```powershell
> Get-WindowsFeature RSAT* | Where-Object Installed | Select-Object Name, DisplayName
> ```
