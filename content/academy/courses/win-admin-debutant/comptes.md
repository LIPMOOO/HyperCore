# Comptes et groupes locaux

Chaque ordinateur Windows possède sa propre base de comptes, la **SAM** (*Security Account Manager*). Ces comptes ne sont valables que sur cette machine.

## Les types de comptes

| Type | Droits | Usage recommandé |
| --- | --- | --- |
| **Administrateur** | Contrôle total de la machine | Tâches d'administration ponctuelles |
| **Utilisateur standard** | Ne modifie que son profil | Usage quotidien |
| **Compte Microsoft** | Compte en ligne lié à la session | Postes personnels |
| **Compte de service** | Exécute un service | Applications, jamais pour une personne |

> [!WARNING]
> Ne travaillez pas au quotidien avec un compte administrateur. Un logiciel malveillant lancé dans votre session hériterait de tous vos droits.

## Les groupes intégrés

Les droits se donnent à des **groupes**, pas directement aux comptes :

- **Administrateurs** (SID `S-1-5-32-544`) : contrôle total.
- **Utilisateurs** (`S-1-5-32-545`) : usage standard.
- **Utilisateurs du Bureau à distance** (`S-1-5-32-555`) : autorisés à se connecter en RDP.
- **Opérateurs de sauvegarde** (`S-1-5-32-551`) : peuvent sauvegarder et restaurer tous les fichiers.

Le nom affiché change avec la langue du système, mais le **SID** reste identique. Vos scripts restent ainsi portables.

## Le contrôle de compte d'utilisateur (UAC)

Même un administrateur travaille par défaut avec un **jeton filtré**, sans droits élevés. Quand une action le demande, l'UAC affiche une fenêtre de confirmation sur le *bureau sécurisé*.

> [!TIP]
> Ne désactivez jamais l'UAC. Abaisser son niveau ne fait qu'ouvrir une porte aux programmes indésirables.

## Gérer les comptes en ligne de commande

```powershell
# Lister les comptes locaux
Get-LocalUser

# Créer un compte standard
$mdp = Read-Host -AsSecureString "Mot de passe"
New-LocalUser -Name "alice" -Password $mdp -FullName "Alice Martin"

# Ajouter au groupe Utilisateurs
Add-LocalGroupMember -SID "S-1-5-32-545" -Member "alice"

# Désactiver puis supprimer
Disable-LocalUser -Name "alice"
Remove-LocalUser -Name "alice"
```

L'équivalent historique existe encore avec `net user` et `net localgroup` :

```bat
net user bob P@ssw0rd! /add
net localgroup Administrateurs bob /add
```

> [!NOTE]
> `net user` affiche le mot de passe en clair dans l'historique de la console. Préférez `Read-Host -AsSecureString`.

> [!EXERCISE]
> Créez un compte `test-rdp`, autorisez-le à se connecter en Bureau à distance, puis vérifiez la liste des membres du groupe.

> [!SOLUTION]
> ```powershell
> New-LocalUser -Name test-rdp -Password (Read-Host -AsSecureString)
> Add-LocalGroupMember -SID S-1-5-32-555 -Member test-rdp
> Get-LocalGroupMember -SID S-1-5-32-555
> ```
