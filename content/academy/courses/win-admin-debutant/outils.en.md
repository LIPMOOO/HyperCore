# Administration tools

Windows offers several families of tools. Knowing them saves you from looking for an option in the wrong place.

## Settings and Control Panel

- **Settings** (`Win + I`): the modern interface, designed for end users. It covers networking, accounts, updates and apps.
- **Control Panel** (`control`): the legacy interface. Some options still only exist there, such as advanced power options or the old network wizards.

> [!TIP]
> Type a tool's name directly in the Start menu. The `.msc` and `.cpl` shortcuts below are even faster with `Win + R`.

## The MMC console and its snap-ins

The **Microsoft Management Console** (MMC) hosts *snap-ins*. Each one manages a specific area:

| Shortcut | Tool | Use |
| --- | --- | --- |
| `compmgmt.msc` | Computer Management | Groups most of the tools below |
| `lusrmgr.msc` | Local Users and Groups | Local accounts (missing from Home editions) |
| `services.msc` | Services | Start, stop, startup type |
| `diskmgmt.msc` | Disk Management | Partitions, volumes, drive letters |
| `eventvwr.msc` | Event Viewer | System, application and security logs |
| `taskschd.msc` | Task Scheduler | Automatic tasks |
| `devmgmt.msc` | Device Manager | Drivers and hardware |
| `gpedit.msc` | Local Group Policy | Configuration rules (Pro editions and above) |

You can build your own console: run `mmc`, then **File › Add/Remove Snap-in**, and save it as a `.msc` file.

## Task Manager and Resource Monitor

**Task Manager** (`Ctrl + Shift + Esc`) shows processes, performance, startup apps and services. **Resource Monitor** (`resmon`) goes further: which process is using a given file, network port or disk.

> [!NOTE]
> To find the program that locks a file, open `resmon`, go to the **CPU** tab and search for the file name in **Associated Handles**.

## Command-line consoles

- **Command Prompt** (`cmd`): the legacy commands (`ipconfig`, `net`, `sc`, `diskpart`…).
- **PowerShell**: the modern, object-oriented administration shell. It is the reference tool for automation.
- **Windows Terminal**: the app that hosts these shells in tabs.

Many actions require **administrator rights**. Right-click the tool, then choose **Run as administrator**.

> [!EXERCISE]
> Create a personal MMC console containing **Services**, **Event Viewer** and **Disk Management**. Save it to the Desktop as `Admin.msc`.

> [!SOLUTION]
> `Win + R` › `mmc` › **File › Add/Remove Snap-in** › add the three snap-ins for the **local computer** › **OK** › **File › Save As** › `Admin.msc`.
