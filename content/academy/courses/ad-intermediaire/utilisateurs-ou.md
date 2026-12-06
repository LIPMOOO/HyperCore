# OU et comptes utilisateurs

## Créer une arborescence d'OU

```powershell
$racine = (Get-ADDomain).DistinguishedName
New-ADOrganizationalUnit -Name "Entreprise" -Path $racine
"Utilisateurs","Ordinateurs","Groupes","Comptes de service" | ForEach-Object {
    New-ADOrganizationalUnit -Name $_ -Path "OU=Entreprise,$racine"
}
```

Les OU sont protégées contre la suppression accidentelle par défaut. Pour en supprimer une :

```powershell
Set-ADOrganizationalUnit "OU=Test,DC=lab,DC=local" -ProtectedFromAccidentalDeletion $false
Remove-ADOrganizationalUnit "OU=Test,DC=lab,DC=local" -Recursive
```

> [!TIP]
> Les conteneurs par défaut `CN=Users` et `CN=Computers` ne sont **pas** des OU : on ne peut pas y lier de GPO. Redirigez les nouveaux objets vers vos OU avec `redirusr` et `redircmp`.

## Les attributs importants d'un utilisateur

| Attribut | Exemple | Rôle |
| --- | --- | --- |
| `sAMAccountName` | `alice.martin` | Connexion historique (`LAB\alice.martin`), 20 caractères au plus |
| `userPrincipalName` | `alice.martin@lab.local` | Connexion moderne, au format adresse e-mail |
| `displayName` | `Alice Martin` | Nom affiché |
| `department`, `title` | `Comptabilité`, `Assistante` | Utiles pour les filtres et les groupes dynamiques |
| `manager` | DN du responsable | Organigramme |

## Créer des comptes en masse depuis un CSV

```text
Prenom;Nom;Service;Fonction
Alice;Martin;Comptabilite;Assistante
Bruno;Petit;Informatique;Technicien
```

```powershell
$mdp = Read-Host -AsSecureString "Mot de passe initial"
Import-Csv .\arrivees.csv -Delimiter ';' | ForEach-Object {
    $sam = ("{0}.{1}" -f $_.Prenom, $_.Nom).ToLower()
    $ou  = "OU=$($_.Service),OU=Utilisateurs,OU=Entreprise,DC=lab,DC=local"
    New-ADUser -Name "$($_.Prenom) $($_.Nom)" -GivenName $_.Prenom -Surname $_.Nom `
      -SamAccountName $sam -UserPrincipalName "$sam@lab.local" `
      -Department $_.Service -Title $_.Fonction -Path $ou `
      -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
}
```

## Les opérations courantes

```powershell
Get-ADUser alice.martin -Properties *                     # tout voir
Search-ADAccount -LockedOut                               # comptes verrouillés
Unlock-ADAccount alice.martin
Set-ADAccountPassword alice.martin -Reset -NewPassword (Read-Host -AsSecureString)
Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly   # inactifs depuis 90 jours
Disable-ADAccount alice.martin
Move-ADObject (Get-ADUser alice.martin) -TargetPath "OU=Departs,OU=Entreprise,DC=lab,DC=local"
```

## Déléguer l'administration

Clic droit sur une OU, puis **Délégation de contrôle** : par exemple, permettre au groupe `Support` de réinitialiser les mots de passe des utilisateurs de l'OU, sans autre droit.

> [!WARNING]
> N'ajoutez pas les techniciens au groupe **Admins du domaine** pour leur faciliter la vie. La délégation par OU limite les dégâts en cas d'erreur ou de compromission.

> [!EXERCISE]
> Trouvez les utilisateurs actifs qui ne se sont jamais connectés.

> [!SOLUTION]
> ```powershell
> Get-ADUser -Filter 'Enabled -eq $true' -Properties LastLogonDate | Where-Object { -not $_.LastLogonDate }
> ```
