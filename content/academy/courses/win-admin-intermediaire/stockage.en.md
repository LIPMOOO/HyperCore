# Disks, volumes and NTFS permissions

## From disk to volume

1. **Disk**: the physical or virtual device. It is initialized as **GPT** (modern, required for UEFI) or **MBR** (legacy, limited to 2 TB).
2. **Partition**: a portion of the disk.
3. **Volume**: a formatted partition (NTFS, ReFS, FAT32, exFAT), with a drive letter or a mount point.

## With PowerShell

```powershell
Get-Disk
Get-Partition
Get-Volume

# Prepare a new blank disk (number 1)
Initialize-Disk -Number 1 -PartitionStyle GPT
New-Partition -DiskNumber 1 -UseMaximumSize -DriveLetter D |
  Format-Volume -FileSystem NTFS -NewFileSystemLabel "Donnees"

# Extend a volume after growing the virtual disk
$max = (Get-PartitionSupportedSize -DriveLetter D).SizeMax
Resize-Partition -DriveLetter D -Size $max
```

> [!WARNING]
> `Clear-Disk` and the `diskpart` `clean` command wipe the **whole** disk, with no recycle bin. Double-check the disk number with `Get-Disk`.

## With diskpart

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

## NTFS permissions

Every file and folder carries an **ACL** (access control list). It is made of **ACEs**, the entries that grant or deny a right to a user or a group.

| Right | Allows you to |
| --- | --- |
| Read | Read the content and attributes |
| Read & execute | Read and run programs |
| Write | Create files and folders |
| Modify | Read, write **and delete** |
| Full control | Everything, including changing permissions |

### Rules to remember

- Permissions are **inherited** from the parent folder by default.
- An **explicit deny** wins over an allow.
- Rights **add up** across the groups of the same user.
- Over the network, the more restrictive of the two permissions applies: **share** or **NTFS**.

```powershell
icacls D:\Projets                                  # show the ACL
icacls D:\Projets /grant "Comptabilite:(OI)(CI)M"  # modify, inherited
icacls D:\Projets /remove "Users"                  # remove a group
icacls D:\Projets /inheritance:d                   # break inheritance, copying entries
```

`(OI)` means *Object Inherit*: files inherit. `(CI)` means *Container Inherit*: subfolders inherit.

> [!TIP]
> Always grant rights to **groups**, never to named users. When someone changes jobs, you only need to change their groups.

> [!EXERCISE]
> On `D:\Archives`, the `Readers` group must be able to read without modifying, and inheritance must be broken.

> [!SOLUTION]
> ```powershell
> icacls D:\Archives /inheritance:d
> icacls D:\Archives /grant "Readers:(OI)(CI)RX"
> ```
