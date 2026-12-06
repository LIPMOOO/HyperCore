# Les stratégies de groupe (GPO)

Une **GPO** est un ensemble de paramètres appliqués automatiquement aux ordinateurs et aux utilisateurs d'un site, d'un domaine ou d'une OU.

## Configuration ordinateur et configuration utilisateur

- **Configuration ordinateur** : appliquée au démarrage et toutes les 90 minutes environ. Elle couvre la sécurité, les logiciels, les scripts de démarrage et le pare-feu.
- **Configuration utilisateur** : appliquée à l'ouverture de session. Elle couvre le bureau, les lecteurs réseau, les restrictions et les scripts de connexion.

Dans chaque partie, on trouve des **stratégies** (réglages imposés et verrouillés) et des **préférences** (valeurs initiales que l'utilisateur peut modifier : lecteurs, raccourcis, registre…).

## L'ordre d'application : LSDOU

1. **L**ocale
2. **S**ite
3. **D**omaine
4. **OU** (de la plus haute à la plus proche de l'objet)

La **dernière appliquée gagne** en cas de conflit. Deux options modifient cet ordre :

- **Bloquer l'héritage**, sur une OU : les GPO des niveaux supérieurs ne descendent plus.
- **Appliqué** (*Enforced*), sur un lien : la GPO passe outre les blocages et gagne les conflits.

> [!WARNING]
> Utilisez le blocage et l'application forcée avec parcimonie. Ils rendent très vite le résultat imprévisible pour le collègue qui reprendra l'infrastructure.

## Le filtrage

- **Filtrage de sécurité** : la GPO ne s'applique qu'aux membres d'un groupe. Gardez le droit **Lecture** pour *Utilisateurs authentifiés*, sinon la GPO n'est plus lisible.
- **Filtre WMI** : par exemple, uniquement sur les portables, ou sur une version d'OS donnée.

## Quelques GPO classiques

| Besoin | Emplacement |
| --- | --- |
| Lecteur réseau `S:` | Utilisateur › Préférences › Paramètres Windows › Mappages de lecteurs |
| Politique de mot de passe | Ordinateur › Stratégies › Paramètres Windows › Paramètres de sécurité › Stratégies de comptes (GPO du domaine) |
| Fond d'écran imposé | Utilisateur › Stratégies › Modèles d'administration › Bureau › Bureau |
| Bloquer les supports USB | Ordinateur › Stratégies › Modèles d'administration › Système › Accès au stockage amovible |
| Déployer un logiciel `.msi` | Ordinateur › Stratégies › Paramètres du logiciel › Installation de logiciel |

## Créer et lier en PowerShell

```powershell
$gpo = New-GPO -Name "Postes - Écran de veille"
Set-GPRegistryValue -Name $gpo.DisplayName -Key "HKCU\Software\Policies\Microsoft\Windows\Control Panel\Desktop" `
  -ValueName ScreenSaveTimeOut -Type String -Value 600
New-GPLink -Name $gpo.DisplayName -Target "OU=Utilisateurs,OU=Entreprise,DC=lab,DC=local"
```

## Diagnostiquer

```powershell
gpupdate /force            # appliquer immédiatement
gpresult /r                # GPO appliquées et filtrées pour la session
gpresult /h rapport.html   # rapport détaillé
Get-GPResultantSetOfPolicy -ReportType Html -Path rsop.html
```

> [!TIP]
> La console **Gestion des stratégies de groupe** propose aussi la **Modélisation** (simuler le résultat pour un utilisateur et un ordinateur) et les **Résultats** (le constat réel sur une machine).

> [!EXERCISE]
> Une GPO liée à l'OU `Postes` ne s'applique pas à `PC-07`. Citez trois causes possibles.

> [!SOLUTION]
> L'ordinateur n'est pas dans l'OU (ou dans `CN=Computers`). Un filtrage de sécurité ou un filtre WMI l'exclut. Les paramètres sont dans la partie **Utilisateur** alors que l'OU contient des ordinateurs. Autres pistes : un blocage d'héritage, une réplication SYSVOL incomplète, ou un poste qui ne joint pas le DC (DNS). `gpresult /r` sur le poste tranche.
