<div align="center">

<img src="docs/banner.svg" alt="HYPERCORE Studio" width="100%" />

<br />

**Machines virtuelles, serveurs, réseau, musique et formation : tout dans une seule application Windows.**<br />
Moderne, personnalisable, et 100 % locale.

<br />

[![CI](https://github.com/LIPMOOO/HyperCore/actions/workflows/ci.yml/badge.svg)](https://github.com/LIPMOOO/HyperCore/actions/workflows/ci.yml)
![Plateforme](https://img.shields.io/badge/plateforme-Windows%2010%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Langues](https://img.shields.io/badge/langues-FR%20%C2%B7%20EN-7c5cff)
![Local first](https://img.shields.io/badge/donn%C3%A9es-100%25%20locales-2fd38c)

<br />

[Fonctionnalités](#-fonctionnalités) ·
[Captures](#-aperçu) ·
[Installation](#-installation) ·
[Sécurité](#-sécurité--confidentialité) ·
[Mises à jour](#-mises-à-jour) ·
[Développement](#-développement) ·
[Feuille de route](#-feuille-de-route)

</div>

<br />

<p align="center">
  <img src="docs/screenshots/dashboard.jpg" alt="Tableau de bord de HYPERCORE Studio" width="100%" />
</p>

## ✨ En bref

HYPERCORE Studio réunit les outils d'un technicien ou d'un passionné d'informatique dans une interface soignée :

- 🖥️ **Pilotez vos VM** VirtualBox, VMware Workstation et Proxmox au même endroit.
- 🔐 **Connectez-vous à vos serveurs** en SSH ou en Bureau à distance en un clic.
- 🌐 **Surveillez votre réseau** sur une carte interactive, avec une alerte dès qu'un équipement tombe.
- 🎵 **Écoutez votre musique** pendant que vous travaillez.
- 🎓 **Apprenez** Windows Server, Active Directory, les réseaux et Docker, avec des labs sur vos propres VM.

Tout reste sur votre machine : pas de compte en ligne, pas de télémétrie.

## 🧩 Fonctionnalités

<table>
<tr>
<td width="50%" valign="top">

### 🖥️ Virtualisation
- **VirtualBox**, **VMware Workstation** et **Proxmox VE** dans une seule liste
- Créer, démarrer, arrêter, redémarrer, mettre en pause, cloner, configurer, supprimer
- Importer et exporter (OVA / OVF, sauvegardes Proxmox)
- Instantanés : prendre, restaurer, supprimer
- Détails : état, OS, CPU, RAM, stockage, réseau, adresse IP, matériel
- **Actions groupées** sur plusieurs VM à la fois
- Confirmation avant les opérations sensibles

</td>
<td width="50%" valign="top">

### 🔐 Administration système
- Registre de serveurs Linux et Windows, organisé par groupes
- **Terminal SSH** intégré (xterm.js), plusieurs sessions en onglets
- **Bureau à distance (RDP)** en un clic, identifiants transmis automatiquement
- État en direct : en ligne, uptime, charge, mémoire, disques
- Vérification des clés d'hôte SSH (empreinte SHA-256)
- Passage rapide d'un serveur à l'autre

</td>
</tr>
<tr>
<td valign="top">

### 🌐 Supervision réseau
- **Carte interactive** : glisser-déposer, liens entre équipements, mini-carte
- **Découverte automatique** du sous-réseau (ping, ARP, DNS inverse)
- Surveillance continue et **alertes** discrètes en cas de panne ou de retour
- Outils : ping, traceroute, DNS, scan de ports, interfaces, Wake-on-LAN

</td>
<td valign="top">

### 🎵 Musique
- Bibliothèque locale (MP3, FLAC, M4A, OGG, WAV…) avec pochettes et métadonnées
- **Webradios** par style (radio-browser.info)
- Lecture en arrière-plan avec un lecteur toujours visible
- **Visualiseur** (barres, onde, cercle), historique d'écoute, favoris
- Ambiances par activité, associées aux espaces de travail

</td>
</tr>
<tr>
<td valign="top">

### 🎓 Academy
- 4 domaines : **Administration Windows**, **Windows Server & AD**, **Réseaux**, **Docker & conteneurs**
- 3 niveaux : débutant, intermédiaire, avancé
- **12 cours, 36 chapitres** au style documentation : encadrés, exercices avec solution masquée, code coloré et ressources officielles
- Cours et labs disponibles **en français et en anglais**, selon la langue de l'interface
- **12 labs sur vos propres VM** : machines requises, étapes guidées, vérification automatique de chaque étape par SSH, instantané de la VM avant de commencer et retour à l'état initial en un clic
- **Bibliothèque PDF** avec lecteur intégré (zoom, recherche), notes par chapitre ou par document
- **Fiches de révision** à répétition espacée (système de Leitner)

</td>
<td valign="top">

### ⚙️ Outils & personnalisation
- **Tableau de bord** à widgets : CPU, RAM, VM actives, état des VM, lecteur…
- **Automatisations visuelles** : 16 blocs (déclencheurs, conditions oui/non, actions) à glisser et relier, modèles prêts à l'emploi, vérification avant activation et journal d'exécution en direct
- **Disques virtuels** de tous les hyperviseurs (créer, agrandir, cloner, compacter, repérer les disques orphelins)
- **Sauvegardes** planifiées du profil, restauration en un clic et annulable
- **6 thèmes**, couleur d'accent, effet verre, animations, taille du texte
- **Espaces de travail** multiples, onglets détachables, plein écran
- Interface **entièrement bilingue** français / anglais, changement de langue à chaud

</td>
</tr>
</table>

## 📸 Aperçu

<table>
<tr>
<td width="50%"><img src="docs/screenshots/virtualization.jpg" alt="Virtualisation" /><p align="center"><sub><b>Virtualisation</b> : toutes les VM et leur détail</sub></p></td>
<td width="50%"><img src="docs/screenshots/network.jpg" alt="Carte réseau" /><p align="center"><sub><b>Réseau</b> : carte interactive supervisée en direct</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/settings.jpg" alt="Thèmes" /><p align="center"><sub><b>Personnalisation</b> : thèmes, accent, animations</sub></p></td>
<td><img src="docs/screenshots/updates.jpg" alt="Mises à jour" /><p align="center"><sub><b>Mises à jour</b> : automatiques ou à la demande</sub></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/login.jpg" alt="Écran de connexion" /><p align="center"><sub><b>Profils locaux</b> protégés par mot de passe</sub></p></td>
</tr>
</table>

> [!TIP]
> Pas encore d'hyperviseur installé ? Le **mode démonstration** (activé par défaut) ajoute des VM et un réseau simulés, marqués `DÉMO`, pour découvrir l'application tout de suite.

## 📦 Installation

1. Téléchargez `HYPERCORE-Studio-Setup-x.y.z.exe` depuis la page [**Releases**](https://github.com/LIPMOOO/HyperCore/releases).
2. Lancez l'installateur (en français ou en anglais) et choisissez le dossier d'installation.
3. Au premier lancement, créez votre **profil local** et son mot de passe.

**Pour piloter vos machines** (chaque élément est facultatif) :

| Outil | Utilisé pour |
| --- | --- |
| [VirtualBox](https://www.virtualbox.org/) | VM VirtualBox (via `VBoxManage`) |
| [VMware Workstation](https://www.vmware.com/products/desktop-hypervisor/workstation-and-fusion) | VM VMware (via `vmrun`, `vmware-vdiskmanager`, `ovftool`) |
| Proxmox VE | Accès par **jeton API**, à créer dans *Datacenter › Permissions › API Tokens* |
| Client OpenSSH / RDP | Intégrés : rien à installer |

Les chemins sont détectés automatiquement. Vous pouvez aussi les indiquer dans **Paramètres › Virtualisation**.

## 🛡️ Sécurité & confidentialité

| | |
| --- | --- |
| 🔑 **Mot de passe au démarrage** | Haché avec **scrypt** (N = 2¹⁵). Accès verrouillé après 5 échecs. |
| 🗄️ **Coffre-fort chiffré** | Mots de passe des serveurs, passphrases et jetons Proxmox chiffrés en **AES-256-GCM** avec une clé dérivée du mot de passe. Ils ne quittent jamais le processus principal. |
| 👥 **Profils multiples** | Chaque profil a ses propres données, réglages et coffre-fort. |
| 🧱 **Isolation** | Interface en *sandbox* avec `contextIsolation`, un pont IPC restreint à une liste blanche et une CSP stricte. |
| 🔏 **SSH et TLS vérifiés** | Empreintes des clés d'hôte SSH mémorisées. Épinglage optionnel du certificat Proxmox. |
| ⚠️ **Confirmations** | Demandées avant d'arrêter, de modifier ou de supprimer une VM. |
| 🏠 **Local first** | Aucune télémétrie ni compte en ligne. Vos données restent dans `%APPDATA%\HYPERCORE Studio\data`. |

## 🔄 Mises à jour

HYPERCORE récupère les nouvelles versions depuis les **releases GitHub** du projet. Choisissez votre mode dans **Paramètres › Mises à jour** :

| Mode | Comportement |
| --- | --- |
| ⚡ **Automatique** | Télécharge en arrière-plan et installe à la fermeture de l'application, ou tout de suite si vous redémarrez. |
| 🔔 **Me prévenir** *(par défaut)* | Affiche une notification et un indicateur dans la barre de titre. Vous choisissez quand installer. |
| ✋ **Manuel** | Ne vérifie que lorsque vous cliquez sur « Rechercher ». |

> [!IMPORTANT]
> **Aucune perte de données.** L'installateur ne touche jamais au dossier de données, même en cas de désinstallation. Une **copie de sécurité** est faite avant chaque mise à jour (les 3 dernières sont gardées). Si une version change le format des données, une **migration versionnée** les convertit, après une copie préalable.

## 🛠️ Développement

**Prérequis :** Node.js 22 et npm. Le paquet final se construit sous Windows.

```bash
git clone https://github.com/LIPMOOO/HyperCore.git
cd HyperCore
npm install
npm run dev          # lance l'application avec rechargement à chaud
```

| Commande | Description |
| --- | --- |
| `npm run dev` | Mode développement (electron-vite + HMR) |
| `npm run typecheck` | Vérification TypeScript (processus principal et interface) |
| `npm test` | Tests unitaires (Vitest) |
| `npm run build` | Compilation de production dans `out/` |
| `npm run dist:win` | Installateur Windows `.exe` (NSIS) dans `release/` |
| `npm run release:patch` | Nouvelle version + tag. La CI publie la release. |

### 🏗️ Architecture

```mermaid
flowchart LR
  subgraph UI["🖼️ Interface — React 19 (sandbox)"]
    M[Modules<br/>Virtualisation · Admin · Réseau<br/>Musique · Academy · Outils]
    S[(Stores Zustand)]
    M <--> S
  end
  subgraph P["🔌 Preload"]
    B[Pont IPC<br/>liste blanche]
  end
  subgraph Main["⚙️ Processus principal — Node.js"]
    H[Hyperviseurs<br/>VirtualBox · VMware · Proxmox]
    X[SSH · RDP · Réseau]
    D[Musique · Academy]
    V[(Profils + coffre<br/>AES-256-GCM)]
    U[Mises à jour<br/>& migrations]
  end
  UI <--> B <--> Main
  H --> VB[VBoxManage]
  H --> VM[vmrun]
  H --> PX[API Proxmox]
  U --> GH[GitHub Releases]
```

<details>
<summary><b>📁 Structure du projet</b></summary>

```
HyperCore/
├── src/
│   ├── main/                  # Processus principal (Node.js)
│   │   ├── index.ts           # Fenêtres, IPC, protocole hcmedia://
│   │   └── services/
│   │       ├── hypervisors/   # virtualbox · vmware · proxmox · demo
│   │       ├── profiles.ts    # Profils, stockage JSON, coffre chiffré
│   │       ├── ssh.ts         # Sessions SSH (ssh2)
│   │       ├── servers.ts     # État des serveurs, RDP
│   │       ├── network.ts     # Découverte, outils, surveillance
│   │       ├── music.ts       # Bibliothèque, métadonnées, webradios
│   │       ├── academy.ts     # Catalogue de cours, PDF
│   │       ├── backup.ts      # Sauvegardes planifiées
│   │       ├── migrations.ts  # Format des données versionné
│   │       └── updater.ts     # Mises à jour GitHub
│   ├── preload/               # Pont sécurisé contextBridge
│   ├── renderer/              # Interface React
│   │   └── src/
│   │       ├── components/    # Shell, UI, connexion, mises à jour
│   │       ├── modules/       # Un dossier par module
│   │       ├── stores/        # État global (Zustand)
│   │       └── styles/        # Système de design et thèmes
│   └── shared/                # Types et logique partagés
├── content/academy/           # Cours livrés avec l'application (FR + *.en)
├── tests/                     # Tests Vitest
├── docs/                      # Bannière et captures du README
└── .github/workflows/         # CI et publication des releases
```

</details>

<details>
<summary><b>🧰 Stack technique</b></summary>

| Domaine | Technologies |
| --- | --- |
| Application | Electron 45, electron-vite, electron-builder (NSIS) |
| Interface | React 19, TypeScript 7, Zustand, lucide-react |
| Terminal | xterm.js 6, ssh2 |
| Carte réseau & automatisations | React Flow (@xyflow/react) |
| Musique | music-metadata, Web Audio API |
| Academy | react-markdown, remark-gfm, rehype-highlight, pdf.js |
| Qualité | Vitest, GitHub Actions (Linux + Windows) |
| Mises à jour | electron-updater + GitHub Releases |

</details>

### 🚀 Publier une version

```bash
npm run release:patch    # 0.1.0 → 0.1.1, crée le tag v0.1.1 et le pousse
```

Le workflow **Release** vérifie que le tag correspond à la version de `package.json`, lance les tests, construit l'installateur, puis le publie sur GitHub avec `latest.yml`. Les applications installées le trouvent ensuite toutes seules.

## 🗺️ Feuille de route

- [x] Socle : profils, coffre chiffré, thèmes, espaces de travail, onglets détachables
- [x] Tableau de bord à widgets personnalisable
- [x] Virtualisation : VirtualBox, VMware Workstation, Proxmox VE
- [x] Administration : SSH intégré, RDP, état des serveurs
- [x] Supervision réseau : carte, découverte, alertes, outils de diagnostic
- [x] Paramètres complets
- [x] Mises à jour automatiques sans perte de données, CI et installateur Windows
- [x] Module Musique (bibliothèque, webradios, ambiances, grand visualiseur)
- [x] Module Academy : 12 cours (4 domaines × 3 niveaux), 12 labs vérifiés par SSH, PDF, notes, révisions
- [x] Stockage & sauvegardes : disques virtuels (créer, agrandir, cloner, compacter), sauvegardes planifiées, restauration annulable
- [x] Éditeur visuel d'automatisations
- [x] Traduction anglaise complète : interface, messages et cours

## 📄 Licence

Projet personnel. Tous droits réservés.

<div align="center">
<br />
<sub>Fait avec ❤️ pour les admins, les homelabs et les curieux.</sub>
</div>
