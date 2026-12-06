# Sites et réplication

## Pourquoi des sites ?

Un **site** regroupe des sous-réseaux reliés par des liens rapides. Il sert à :

- **localiser** les services : un poste de Lyon s'authentifie auprès d'un DC de Lyon ;
- **contrôler la réplication** : fréquente à l'intérieur d'un site, planifiée et compressée entre les sites ;
- **appliquer des GPO** par lieu géographique.

```powershell
New-ADReplicationSite -Name "Lyon"
New-ADReplicationSubnet -Name "10.20.0.0/16" -Site "Lyon"
New-ADReplicationSiteLink -Name "Paris-Lyon" -SitesIncluded "Default-First-Site-Name","Lyon" -Cost 100 -ReplicationFrequencyInMinutes 15
Move-ADDirectoryServer -Identity DC-LYON -Site "Lyon"
```

> [!WARNING]
> Un sous-réseau non déclaré rattache ses clients à un site au hasard. Les postes risquent alors de s'authentifier à l'autre bout du pays, à travers le WAN.

## Comment fonctionne la réplication

- Le **KCC** (*Knowledge Consistency Checker*) construit automatiquement la topologie : un anneau à l'intérieur de chaque site, des connexions entre les sites via des **serveurs tête de pont**.
- Chaque modification porte un **USN** (numéro de séquence) et des métadonnées de version. En cas de conflit, la version la plus récente l'emporte, attribut par attribut.
- Le dossier **SYSVOL** (scripts, GPO) est répliqué par **DFS-R**.

## Surveiller la réplication

```powershell
repadmin /replsummary                  # synthèse : échecs et plus grand delta
repadmin /showrepl * /csv | ConvertFrom-Csv | Where-Object "Number of Failures" -gt 0
repadmin /syncall /AdeP                # forcer la synchronisation de tous les DC
Get-ADReplicationFailure -Target lab.local -Scope Domain
dcdiag /test:replications
```

## Les incidents classiques

| Symptôme | Cause probable |
| --- | --- |
| Erreur 1722 « Le serveur RPC n'est pas disponible » | Pare-feu, DNS, DC éteint |
| Erreur 8606 « Objets persistants » | Un DC est resté hors ligne au-delà de la **durée de vie des objets supprimés** (180 jours) |
| Erreur Kerberos ou de temps | Écart d'horloge supérieur à 5 minutes |
| GPO incohérentes entre DC | Réplication DFS-R du SYSVOL bloquée |

## L'heure, critique pour Kerberos

L'**émulateur PDC** de la forêt est la référence de temps. Synchronisez-le sur une source externe fiable :

```powershell
w32tm /config /manualpeerlist:"0.fr.pool.ntp.org 1.fr.pool.ntp.org" /syncfromflags:manual /reliable:yes /update
w32tm /query /status
```

> [!TIP]
> Si vos DC sont des VM, désactivez la synchronisation horaire de l'hyperviseur (« Synchronisation de l'heure » d'Hyper-V, *time sync* des VMware Tools) pour l'émulateur PDC. Sinon, deux sources de temps se disputent.

> [!EXERCISE]
> Comment vérifier rapidement qu'un utilisateur créé sur DC01 est bien arrivé sur DC02 ?

> [!SOLUTION]
> `Get-ADUser nouvel.utilisateur -Server DC02`. Ou, plus complet : `repadmin /showobjmeta DC02 "CN=Nouvel Utilisateur,OU=…,DC=lab,DC=local"`.
