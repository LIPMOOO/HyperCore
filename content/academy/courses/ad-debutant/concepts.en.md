# Active Directory concepts

**Active Directory Domain Services** (AD DS) is the company directory. It centralizes accounts, computers, groups and configuration rules.

## Logical structure

- **Domain**: an administration and replication boundary, for example `lab.local`. It contains the objects.
- **Tree**: domains that share a contiguous namespace (`lab.local`, `paris.lab.local`).
- **Forest**: all the domains together. It is the **real security boundary**.
- **Organizational unit (OU)**: a folder that holds objects. This is the level where you apply GPOs and delegate administration.

```text
Forest lab.local
└── Domain lab.local
    ├── OU Users
    │   ├── OU Accounting
    │   └── OU IT
    ├── OU Computers
    │   ├── OU Workstations
    │   └── OU Servers
    └── OU Groups
```

> [!TIP]
> Design your OUs to **apply GPOs** and **delegate administration**, not to copy the org chart. Org charts change far more often than technical needs.

## Objects

| Object | Example | Note |
| --- | --- | --- |
| User | `alice.martin` | Identified by a unique SID and a `userPrincipalName` |
| Computer | `PC-0042$` | The machine account has a password too, renewed automatically |
| Group | `GG_Compta` | Security or distribution |
| OU | `OU=Workstations,DC=lab,DC=local` | Manageable container |

Every object has a **distinguished name** (DN), for example `CN=Alice Martin,OU=Accounting,DC=lab,DC=local`.

## Physical structure

- **Domain controller (DC)**: a server that hosts a copy of the directory and authenticates users. Always plan for **at least two**.
- **Site**: a set of well-connected subnets. Clients prefer to authenticate against a DC in their own site.
- **Replication**: DCs exchange their changes. It is fast within a site and scheduled between sites.

## FSMO roles

Some operations can only be performed by a single DC:

| Role | Scope | Function |
| --- | --- | --- |
| Schema master | Forest | Schema changes |
| Domain naming master | Forest | Adding and removing domains |
| RID master | Domain | Hands out blocks of identifiers (RIDs) |
| PDC emulator | Domain | Reference time, passwords, lockouts |
| Infrastructure master | Domain | Cross-domain references |

```powershell
netdom query fsmo
```

## DNS, the backbone of AD

Clients find domain controllers through **SRV records** in DNS (`_ldap._tcp.dc._msdcs.lab.local`).

> [!WARNING]
> A computer that uses the Internet router as its DNS server will not find the domain. Every domain member must query the Active Directory DNS servers.

> [!EXERCISE]
> Write the DN of a computer `PC-HR-01` stored in the `Workstations` OU, itself inside the `Computers` OU of the `lab.local` domain.

> [!SOLUTION]
> `CN=PC-HR-01,OU=Workstations,OU=Computers,DC=lab,DC=local`
