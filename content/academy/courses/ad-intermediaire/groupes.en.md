# Groups and the AGDLP method

## Types and scopes

A group is either a **security** group (it grants rights) or a **distribution** group (it acts as an e-mail list). Its **scope** defines who can be a member and where it can be granted rights:

| Scope | Can contain | Usable for rights |
| --- | --- | --- |
| **Domain local** | Accounts and groups from the whole forest | Only within its domain |
| **Global** | Accounts and global groups from its domain | Across the whole forest |
| **Universal** | Accounts and groups from the whole forest | Across the whole forest |

## The AGDLP method

**A**ccounts → **G**lobal → **D**omain **L**ocal → **P**ermissions

1. **Accounts** (A) go into **global** groups that represent **people**: `GG_Accounting`.
2. Global groups go into **domain local** groups that represent an **access**: `DL_Share_Accounting_RW`.
3. Only domain local groups receive **permissions** (P) on resources.

```text
alice.martin ─┐
bruno.petit  ─┼─► GG_Accounting ─► DL_Share_Accounting_RW ─► Modify on \\SRV01\Accounting
claire.dupont┘                 └─► DL_Printer_Floor2        ─► Print
```

> [!TIP]
> When someone joins or leaves, you only touch **a single global group**. For a new share, you create a domain local group containing the right global groups. You never edit folder ACLs again.

## A naming convention

| Prefix | Meaning |
| --- | --- |
| `GG_` | Global group (people) |
| `DL_` | Domain local group (an access) |
| `GU_` | Universal group |
| `_RO`, `_RW` | Read-only, read-write |

## In PowerShell

```powershell
New-ADGroup -Name GG_Accounting -GroupScope Global -GroupCategory Security -Path "OU=Groups,OU=Company,DC=lab,DC=local"
New-ADGroup -Name DL_Share_Accounting_RW -GroupScope DomainLocal -Path "OU=Groups,OU=Company,DC=lab,DC=local"

Get-ADUser -Filter "Department -eq 'Accounting'" | ForEach-Object { Add-ADGroupMember GG_Accounting -Members $_ }
Add-ADGroupMember DL_Share_Accounting_RW -Members GG_Accounting

Get-ADGroupMember DL_Share_Accounting_RW -Recursive | Select-Object Name   # effective members
Get-ADPrincipalGroupMembership alice.martin | Select-Object Name           # a user's groups
```

Then on the file server:

```powershell
New-SmbShare -Name Accounting -Path D:\Shares\Accounting -ChangeAccess "LAB\DL_Share_Accounting_RW"
icacls D:\Shares\Accounting /grant "LAB\DL_Share_Accounting_RW:(OI)(CI)M"
```

> [!NOTE]
> Group membership is read at **sign-in**: a user added to a group must sign out and back in. On a computer, `whoami /groups` shows the groups in the current token.

## Privileged groups

Keep a close eye on **Domain Admins**, **Enterprise Admins**, **Schema Admins** and **Account Operators**. Their membership must be minimal and audited.

> [!EXERCISE]
> Users of the `GG_Management` group must be able to read the `Accounting` share. What do you create?

> [!SOLUTION]
> A domain local group `DL_Share_Accounting_RO` that contains `GG_Management`. It gets the **Read** right (`(OI)(CI)RX`) on the folder and read access on the share. Existing ACLs don't change.
