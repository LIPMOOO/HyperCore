# Groupes et méthode AGDLP

## Les types et les étendues

Un groupe est de type **sécurité** (il donne des droits) ou **distribution** (il sert de liste de diffusion e-mail). Son **étendue** définit qui peut en être membre et où il peut recevoir des droits :

| Étendue | Peut contenir | Utilisable pour des droits |
| --- | --- | --- |
| **Domaine local** | Comptes et groupes de toute la forêt | Uniquement dans son domaine |
| **Global** | Comptes et groupes globaux de son domaine | Dans toute la forêt |
| **Universel** | Comptes et groupes de toute la forêt | Dans toute la forêt |

## La méthode AGDLP

**A**ccounts → **G**lobal → **D**omain **L**ocal → **P**ermissions

1. Les **comptes** (A) vont dans des groupes **globaux** qui représentent des **personnes** : `GG_Comptabilite`.
2. Les groupes globaux vont dans des groupes de **domaine local** qui représentent un **accès** : `DL_Partage_Compta_RW`.
3. Seuls les groupes de domaine local reçoivent des **permissions** (P) sur les ressources.

```text
alice.martin ─┐
bruno.petit  ─┼─► GG_Comptabilite ─► DL_Partage_Compta_RW ─► Modifier sur \\SRV01\Compta
claire.dupont┘                   └─► DL_Imprimante_Etage2  ─► Imprimer
```

> [!TIP]
> Quand une personne arrive ou part, on ne touche qu'à **un seul groupe global**. Pour un nouveau partage, on crée un groupe de domaine local qui contient les bons groupes globaux. On ne retouche jamais les ACL des dossiers.

## Une convention de nommage

| Préfixe | Signification |
| --- | --- |
| `GG_` | Groupe global (des personnes) |
| `DL_` | Groupe de domaine local (un accès) |
| `GU_` | Groupe universel |
| `_RO`, `_RW` | Lecture seule, lecture-écriture |

## En PowerShell

```powershell
New-ADGroup -Name GG_Comptabilite -GroupScope Global -GroupCategory Security -Path "OU=Groupes,OU=Entreprise,DC=lab,DC=local"
New-ADGroup -Name DL_Partage_Compta_RW -GroupScope DomainLocal -Path "OU=Groupes,OU=Entreprise,DC=lab,DC=local"

Get-ADUser -Filter "Department -eq 'Comptabilite'" | ForEach-Object { Add-ADGroupMember GG_Comptabilite -Members $_ }
Add-ADGroupMember DL_Partage_Compta_RW -Members GG_Comptabilite

Get-ADGroupMember DL_Partage_Compta_RW -Recursive | Select-Object Name   # membres effectifs
Get-ADPrincipalGroupMembership alice.martin | Select-Object Name         # groupes d'un utilisateur
```

Puis sur le serveur de fichiers :

```powershell
New-SmbShare -Name Compta -Path D:\Partages\Compta -ChangeAccess "LAB\DL_Partage_Compta_RW"
icacls D:\Partages\Compta /grant "LAB\DL_Partage_Compta_RW:(OI)(CI)M"
```

> [!NOTE]
> L'appartenance aux groupes est lue à l'**ouverture de session** : un utilisateur ajouté à un groupe doit se déconnecter puis se reconnecter. Sur un poste, `whoami /groups` affiche les groupes du jeton actuel.

## Les groupes à privilèges

Surveillez de près **Admins du domaine**, **Administrateurs de l'entreprise**, **Administrateurs du schéma** et **Opérateurs de compte**. Leur composition doit être minimale et auditée.

> [!EXERCISE]
> Les utilisateurs du groupe `GG_Direction` doivent lire le partage `Compta`. Que créez-vous ?

> [!SOLUTION]
> Un groupe `DL_Partage_Compta_RO`, de domaine local, qui contient `GG_Direction`. Il reçoit le droit **Lecture** (`(OI)(CI)RX`) sur le dossier et la lecture sur le partage. Les ACL existantes ne bougent pas.
