# Local accounts and groups

Every Windows computer has its own account database, the **SAM** (*Security Account Manager*). These accounts are only valid on that machine.

## Account types

| Type | Rights | Recommended use |
| --- | --- | --- |
| **Administrator** | Full control of the machine | Occasional administration tasks |
| **Standard user** | Can only change their own profile | Everyday use |
| **Microsoft account** | Online account linked to the session | Personal computers |
| **Service account** | Runs a service | Applications, never for a person |

> [!WARNING]
> Don't work day to day with an administrator account. Malware started in your session would inherit all of your rights.

## Built-in groups

Rights are granted to **groups**, not directly to accounts:

- **Administrators** (SID `S-1-5-32-544`): full control.
- **Users** (`S-1-5-32-545`): standard use.
- **Remote Desktop Users** (`S-1-5-32-555`): allowed to sign in over RDP.
- **Backup Operators** (`S-1-5-32-551`): can back up and restore every file.

The displayed name changes with the system language, but the **SID** stays the same. That keeps your scripts portable.

## User Account Control (UAC)

Even an administrator works by default with a **filtered token**, without elevated rights. When an action requires it, UAC shows a confirmation window on the *secure desktop*.

> [!TIP]
> Never turn UAC off. Lowering its level only opens a door to unwanted programs.

## Managing accounts from the command line

```powershell
# List local accounts
Get-LocalUser

# Create a standard account
$pwd = Read-Host -AsSecureString "Password"
New-LocalUser -Name "alice" -Password $pwd -FullName "Alice Martin"

# Add to the Users group
Add-LocalGroupMember -SID "S-1-5-32-545" -Member "alice"

# Disable, then delete
Disable-LocalUser -Name "alice"
Remove-LocalUser -Name "alice"
```

The legacy equivalent still exists with `net user` and `net localgroup`:

```bat
net user bob P@ssw0rd! /add
net localgroup Administrators bob /add
```

> [!NOTE]
> `net user` shows the password in clear text in the console history. Prefer `Read-Host -AsSecureString`.

> [!EXERCISE]
> Create a `test-rdp` account, allow it to sign in over Remote Desktop, then check the group's member list.

> [!SOLUTION]
> ```powershell
> New-LocalUser -Name test-rdp -Password (Read-Host -AsSecureString)
> Add-LocalGroupMember -SID S-1-5-32-555 -Member test-rdp
> Get-LocalGroupMember -SID S-1-5-32-555
> ```
