# Les concepts d'Active Directory

**Active Directory Domain Services** (AD DS) est l'annuaire de l'entreprise. Il centralise les comptes, les ordinateurs, les groupes et les règles de configuration.

## La structure logique

- **Domaine** : une frontière d'administration et de réplication, par exemple `lab.local`. Il contient les objets.
- **Arborescence** : des domaines qui partagent un espace de noms contigu (`lab.local`, `paris.lab.local`).
- **Forêt** : l'ensemble de tous les domaines. C'est la **véritable frontière de sécurité**.
- **Unité d'organisation (OU)** : un dossier qui range les objets. C'est à ce niveau qu'on applique les GPO et qu'on délègue l'administration.

```text
Forêt lab.local
└── Domaine lab.local
    ├── OU Utilisateurs
    │   ├── OU Comptabilité
    │   └── OU Informatique
    ├── OU Ordinateurs
    │   ├── OU Postes
    │   └── OU Serveurs
    └── OU Groupes
```

> [!TIP]
> Concevez vos OU pour **appliquer des GPO** et **déléguer l'administration**, pas pour copier l'organigramme. Les organigrammes changent bien plus souvent que les besoins techniques.

## Les objets

| Objet | Exemple | Remarque |
| --- | --- | --- |
| Utilisateur | `alice.martin` | Identifié par un SID unique et un `userPrincipalName` |
| Ordinateur | `PC-0042$` | Le compte machine a aussi un mot de passe, renouvelé automatiquement |
| Groupe | `GG_Compta` | De sécurité ou de distribution |
| OU | `OU=Postes,DC=lab,DC=local` | Conteneur administrable |

Chaque objet a un **nom distinctif** (DN), par exemple `CN=Alice Martin,OU=Comptabilité,DC=lab,DC=local`.

## La structure physique

- **Contrôleur de domaine (DC)** : un serveur qui héberge une copie de l'annuaire et authentifie les utilisateurs. Prévoyez-en toujours **au moins deux**.
- **Site** : un ensemble de sous-réseaux bien connectés entre eux. Les clients s'authentifient de préférence auprès d'un DC de leur site.
- **Réplication** : les DC échangent leurs modifications. Elle est rapide à l'intérieur d'un site et planifiée entre les sites.

## Les rôles FSMO

Certaines opérations ne peuvent être réalisées que par un seul DC :

| Rôle | Portée | Fonction |
| --- | --- | --- |
| Maître de schéma | Forêt | Modifications du schéma |
| Maître d'attribution de noms | Forêt | Ajout et suppression de domaines |
| Maître RID | Domaine | Distribue les blocs d'identifiants (RID) |
| Émulateur PDC | Domaine | Heure de référence, mots de passe, verrouillages |
| Maître d'infrastructure | Domaine | Références entre domaines |

```powershell
netdom query fsmo
```

## DNS, le pilier d'AD

Les clients trouvent les contrôleurs de domaine grâce à des **enregistrements SRV** dans le DNS (`_ldap._tcp.dc._msdcs.lab.local`).

> [!WARNING]
> Un poste qui utilise la box Internet comme serveur DNS ne trouvera pas le domaine. Tous les membres du domaine doivent interroger les DNS d'Active Directory.

> [!EXERCISE]
> Écrivez le DN d'un ordinateur `PC-RH-01` rangé dans l'OU `Postes`, elle-même dans l'OU `Ordinateurs` du domaine `lab.local`.

> [!SOLUTION]
> `CN=PC-RH-01,OU=Postes,OU=Ordinateurs,DC=lab,DC=local`
