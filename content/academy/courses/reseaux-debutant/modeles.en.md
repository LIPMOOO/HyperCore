# The OSI and TCP/IP models

A network is a stack of layers: each one provides a service to the layer above it. Thinking in layers lets you **troubleshoot methodically**.

## The OSI model (7 layers)

| No. | Layer | Role | Examples | Unit |
| --- | --- | --- | --- | --- |
| 7 | Application | Services for the user | HTTP, DNS, SMB, SSH | Data |
| 6 | Presentation | Formatting, encryption | TLS, encoding | Data |
| 5 | Session | Dialogue between applications | RPC | Data |
| 4 | Transport | End to end, ports | **TCP**, **UDP** | Segment |
| 3 | Network | Logical addressing, routing | **IP**, ICMP | Packet |
| 2 | Data link | Physical addressing, local network | **Ethernet**, Wi-Fi, ARP | Frame |
| 1 | Physical | Signals, cables | Copper, fiber, radio | Bits |

> [!TIP]
> A mnemonic, from layer 1 to layer 7: “**P**lease **D**o **N**ot **T**hrow **S**ausage **P**izza **A**way”.

## The TCP/IP model (4 layers)

This is the model actually used on the Internet. It groups the OSI layers together:

| TCP/IP | OSI layers |
| --- | --- |
| Application | 5, 6, 7 |
| Transport | 4 |
| Internet | 3 |
| Network access | 1, 2 |

## Encapsulation

On the way down the stack, each layer adds its own **header**:

```text
[ Ethernet | IP | TCP | HTTP : GET /index.html ] FCS
   MAC dst     IP dst  port 443
   MAC src     IP src  port 51234
```

On arrival, each layer removes its header and passes the rest up to the layer above.

## TCP or UDP?

| | TCP | UDP |
| --- | --- | --- |
| Connection | Yes (three-way handshake) | No |
| Reliability | Acknowledgements, retransmission, guaranteed order | No guarantee |
| Speed | Slower | Very fast |
| Uses | Web, SSH, SMB, e-mail | DNS, DHCP, voice, video, games |

The **TCP handshake**: the client sends `SYN`, the server answers `SYN-ACK`, and the client confirms with `ACK`.

## Ports to know

| Port | Service | Port | Service |
| --- | --- | --- | --- |
| 20/21 | FTP | 389 / 636 | LDAP / LDAPS |
| 22 | SSH | 443 | HTTPS |
| 25 / 587 | SMTP | 445 | SMB |
| 53 | DNS | 3389 | RDP |
| 67/68 | DHCP | 5985/5986 | WinRM |
| 80 | HTTP | 8006 | Proxmox VE |
| 88 | Kerberos | 161/162 | SNMP |

> [!NOTE]
> The **Network** module in HYPERCORE Studio includes a port scanner: try it on your VMs to see which services they expose.

> [!EXERCISE]
> A user cannot open a website, but `ping 1.1.1.1` works. Which layers do you look at?

> [!SOLUTION]
> Layers 1 to 3 work all the way to the Internet, since the ping gets through. Look higher up: **DNS** (layer 7) with `nslookup site.com`, then **port 443** (layer 4) with `Test-NetConnection site.com -Port 443`, and finally a proxy or a certificate.
