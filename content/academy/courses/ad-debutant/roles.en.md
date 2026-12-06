# Windows Server roles and features

Windows Server installs bare. You then add **roles** (what the server provides to the network) and **features** (tools that help the system).

## Editions and installation options

| Option | Description | When to choose it |
| --- | --- | --- |
| **Desktop Experience** | Full graphical interface | Learning, application servers with a GUI |
| **Server Core** | No graphical interface, managed remotely | Production: fewer updates, fewer attacks |

The **Standard** edition covers 2 Windows Server virtual machines; the **Datacenter** edition, an unlimited number.

> [!TIP]
> In a lab, a Server Core with 2 GB of RAM is enough for a domain controller. Manage it from your computer with the RSAT tools or **Windows Admin Center**.

## Main roles

| Role | PowerShell name | Function |
| --- | --- | --- |
| AD DS | `AD-Domain-Services` | Directory, authentication |
| DNS Server | `DNS` | Name resolution |
| DHCP Server | `DHCP` | IP address assignment |
| File Services | `FS-FileServer` | Shares, quotas, DFS |
| Web Server (IIS) | `Web-Server` | Websites and web applications |
| Hyper-V | `Hyper-V` | Virtualization |
| Remote Desktop Services | `RDS-RD-Server` | Application sessions |
| Certificate Services | `AD-Certificate` | Certification authority (PKI) |

## Adding a role

With **Server Manager**: **Manage › Add Roles and Features**. In PowerShell:

```powershell
Get-WindowsFeature | Where-Object Installed            # what is installed
Get-WindowsFeature *DNS*                               # search
Install-WindowsFeature DNS -IncludeManagementTools     # install, with the console
Uninstall-WindowsFeature Web-Server -Remove            # uninstall and remove the binaries
```

## Managing several servers

Server Manager can drive a **server pool**: **Manage › Add Servers**. A single dashboard shows the services, events and roles of each one.

## Naming and preparing a server

Before installing a role:

```powershell
Rename-Computer -NewName SRV-FILES -Restart
Set-TimeZone -Id "GMT Standard Time"
sconfig    # text configuration menu (handy on Server Core)
```

> [!NOTE]
> Change the server's name **before** joining it to the domain or promoting it. Renaming a domain controller is possible, but tricky.

> [!EXERCISE]
> List every installed feature whose name starts with `RSAT`.

> [!SOLUTION]
> ```powershell
> Get-WindowsFeature RSAT* | Where-Object Installed | Select-Object Name, DisplayName
> ```
