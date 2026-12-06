# OUs and user accounts

## Building an OU tree

```powershell
$root = (Get-ADDomain).DistinguishedName
New-ADOrganizationalUnit -Name "Company" -Path $root
"Users","Computers","Groups","Service Accounts" | ForEach-Object {
    New-ADOrganizationalUnit -Name $_ -Path "OU=Company,$root"
}
```

OUs are protected from accidental deletion by default. To delete one:

```powershell
Set-ADOrganizationalUnit "OU=Test,DC=lab,DC=local" -ProtectedFromAccidentalDeletion $false
Remove-ADOrganizationalUnit "OU=Test,DC=lab,DC=local" -Recursive
```

> [!TIP]
> The default `CN=Users` and `CN=Computers` containers are **not** OUs: you can't link GPOs to them. Redirect new objects to your OUs with `redirusr` and `redircmp`.

## Important user attributes

| Attribute | Example | Role |
| --- | --- | --- |
| `sAMAccountName` | `alice.martin` | Legacy sign-in (`LAB\alice.martin`), 20 characters at most |
| `userPrincipalName` | `alice.martin@lab.local` | Modern sign-in, in e-mail address format |
| `displayName` | `Alice Martin` | Displayed name |
| `department`, `title` | `Accounting`, `Assistant` | Useful for filters and dynamic groups |
| `manager` | DN of the manager | Org chart |

## Creating accounts in bulk from a CSV

```text
FirstName;LastName;Department;Title
Alice;Martin;Accounting;Assistant
Bruno;Petit;IT;Technician
```

```powershell
$pwd = Read-Host -AsSecureString "Initial password"
Import-Csv .\newcomers.csv -Delimiter ';' | ForEach-Object {
    $sam = ("{0}.{1}" -f $_.FirstName, $_.LastName).ToLower()
    $ou  = "OU=$($_.Department),OU=Users,OU=Company,DC=lab,DC=local"
    New-ADUser -Name "$($_.FirstName) $($_.LastName)" -GivenName $_.FirstName -Surname $_.LastName `
      -SamAccountName $sam -UserPrincipalName "$sam@lab.local" `
      -Department $_.Department -Title $_.Title -Path $ou `
      -AccountPassword $pwd -ChangePasswordAtLogon $true -Enabled $true
}
```

## Everyday operations

```powershell
Get-ADUser alice.martin -Properties *                     # see everything
Search-ADAccount -LockedOut                               # locked-out accounts
Unlock-ADAccount alice.martin
Set-ADAccountPassword alice.martin -Reset -NewPassword (Read-Host -AsSecureString)
Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly   # inactive for 90 days
Disable-ADAccount alice.martin
Move-ADObject (Get-ADUser alice.martin) -TargetPath "OU=Leavers,OU=Company,DC=lab,DC=local"
```

## Delegating administration

Right-click an OU, then **Delegate Control**: for example, let the `Support` group reset the passwords of the OU's users, with no other right.

> [!WARNING]
> Don't add technicians to **Domain Admins** to make their lives easier. Per-OU delegation limits the damage in case of a mistake or a compromise.

> [!EXERCISE]
> Find the enabled users who have never signed in.

> [!SOLUTION]
> ```powershell
> Get-ADUser -Filter 'Enabled -eq $true' -Properties LastLogonDate | Where-Object { -not $_.LastLogonDate }
> ```
