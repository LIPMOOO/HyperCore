# Containers and virtual machines

## The problem containers solve

“It works on my machine…” An application depends on a specific version of a language, on libraries and on configuration files. A **container** packages the application **and** everything it needs, then runs the same way everywhere.

## Virtual machine or container?

```text
   Virtual machine                      Container
┌─────────┐ ┌─────────┐          ┌───────┐ ┌───────┐ ┌───────┐
│  App A  │ │  App B  │          │ App A │ │ App B │ │ App C │
│  Libs   │ │  Libs   │          │ Libs  │ │ Libs  │ │ Libs  │
│ Guest OS│ │ Guest OS│          └───────┘ └───────┘ └───────┘
└─────────┘ └─────────┘          ┌───────────────────────────┐
┌───────────────────────┐        │      Container engine      │
│      Hypervisor       │        ├───────────────────────────┤
├───────────────────────┤        │   Host system (kernel)     │
│       Hardware        │        │         Hardware           │
└───────────────────────┘        └───────────────────────────┘
```

| | Virtual machine | Container |
| --- | --- | --- |
| Isolation | Strong: separate kernel | Isolated processes, **shared kernel** |
| Startup | Tens of seconds | Under a second |
| Size | Several GB | A few MB to a few hundred MB |
| System | Any | The host kernel's (Linux on Linux) |
| Typical use | Full servers, AD, Windows | Applications, microservices, tools |

> [!NOTE]
> The two complement each other: Docker very often runs **inside** a VM. That is what Docker Desktop does on Windows, with WSL 2, and it is what you will do in the lab.

## How it works under the hood

A container is just a **Linux process** to which the kernel applies:

- **namespaces**: the container gets its own view of processes (PID), the network, mount points and the host name;
- **cgroups**: limits on CPU, memory and I/O;
- a **layered file system** (OverlayFS), built from an image.

## Vocabulary

| Term | Definition |
| --- | --- |
| **Image** | A read-only template: file system and metadata (`nginx:1.27`) |
| **Container** | A running instance of an image, with a writable layer |
| **Registry** | A server that stores images (Docker Hub, GHCR, private registry) |
| **Tag** | The version of an image (`:alpine`, `:1.27`, `:latest`) |
| **Volume** | Persistent storage, independent of the container's lifecycle |

> [!WARNING]
> A container is **ephemeral**: anything written to its writable layer disappears when it is removed. Data you want to keep goes into **volumes**.

> [!EXERCISE]
> You need to host an Active Directory domain controller and a small internal wiki. Which one do you containerize?

> [!SOLUTION]
> The **wiki**, a web application with its dependencies: an ideal candidate. The **domain controller** is a full Windows server, with its own kernel and system services: it goes in a **VM**.
