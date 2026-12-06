# Disques, volumes et permissions NTFS

## Du disque au volume

1. **Disque** : le périphérique physique ou virtuel. Il est initialisé en **GPT** (moderne, obligatoire en UEFI) ou en **MBR** (ancien, limité à 2 To).
2. **Partition** : une portion du disque.
3. **Volume** : une partition formatée (NTFS, ReFS, FAT32, exFAT), avec une lettre ou un point de montage.

## Avec PowerShell

```powershell
Get-Disk
Get-Partition
Get-Volume

# Préparer un nouveau disque vierge (numéro 1)
Initialize-Disk -Number 1 -PartitionStyle GPT
New-Partition -DiskNumber 1 -UseMaximumSize -DriveLetter D |
  Format-Volume -FileSystem NTFS -NewFileSystemLabel "Donnees"

# Agrandir un volume après avoir agrandi le disque virtuel
$max = (Get-PartitionSupportedSize -DriveLetter D).SizeMax
Resize-Partition -DriveLetter D -Size $max
```

> [!WARNING]
> `Clear-Disk` et la commande `clean` de `diskpart` effacent **tout** le disque sans corbeille. Vérifiez deux fois le numéro du disque avec `Get-Disk`.

## Avec diskpart

```text
diskpart
list disk
select disk 1
list partition
create partition primary
format fs=ntfs quick label=Donnees
assign letter=E
exit
```

## Les permissions NTFS

Chaque fichier et dossier porte une **ACL** (liste de contrôle d'accès). Elle est composée d'**ACE**, les entrées qui accordent ou refusent un droit à un utilisateur ou à un groupe.

| Droit | Permet de |
| --- | --- |
| Lecture | Lire le contenu et les attributs |
| Lecture et exécution | Lire et lancer des programmes |
| Écriture | Créer des fichiers et des dossiers |
| Modification | Lire, écrire **et supprimer** |
| Contrôle total | Tout, y compris changer les permissions |

### Les règles à retenir

- Les permissions sont **héritées** du dossier parent par défaut.
- Un **refus explicite** l'emporte sur une autorisation.
- Les droits se **cumulent** entre les groupes d'un même utilisateur.
- À travers le réseau, c'est la plus restrictive des permissions qui s'applique : **partage** ou **NTFS**.

```powershell
icacls D:\Projets                                  # afficher l'ACL
icacls D:\Projets /grant "Comptabilite:(OI)(CI)M"  # modification, héritée
icacls D:\Projets /remove "Utilisateurs"           # retirer un groupe
icacls D:\Projets /inheritance:d                   # couper l'héritage en copiant
```

`(OI)` signifie *Object Inherit* : les fichiers héritent. `(CI)` signifie *Container Inherit* : les sous-dossiers héritent.

> [!TIP]
> Donnez toujours les droits à des **groupes**, jamais à des utilisateurs nommés. Quand quelqu'un change de poste, il suffit de changer ses groupes.

> [!EXERCISE]
> Sur `D:\Archives`, le groupe `Lecteurs` doit pouvoir lire sans modifier, et l'héritage doit être coupé.

> [!SOLUTION]
> ```powershell
> icacls D:\Archives /inheritance:d
> icacls D:\Archives /grant "Lecteurs:(OI)(CI)RX"
> ```
