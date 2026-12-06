# Switching and VLANs

## How a switch learns

A **switch** reads the **source** MAC address of each frame and records it in its **MAC table** (port ↔ MAC). It then sends each frame only to the port of the destination MAC. If the destination is unknown, or the frame is a broadcast, it sends it out of **all** ports.

```text
show mac address-table        (Cisco)
bridge fdb show               (Linux)
```

## Why VLANs?

A **VLAN** (*Virtual LAN*) splits one physical switch into several **isolated** logical networks:

- each VLAN has its own **broadcast domain**;
- uses are kept apart (workstations, telephony, servers, guests, administration) without buying more hardware;
- two VLANs communicate **only through a router**, and therefore through a firewall if there is one.

| VLAN | Name | Network |
| --- | --- | --- |
| 10 | WORKSTATIONS | 10.0.10.0/24 |
| 20 | SERVERS | 10.0.20.0/24 |
| 30 | VOICE | 10.0.30.0/24 |
| 99 | ADMIN | 10.0.99.0/24 |
| 100 | GUESTS | 192.168.100.0/24 |

## Access ports and trunk ports

- **Access**: the port belongs to **one** VLAN. Workstations and printers plug in here. Frames travel untagged.
- **Trunk** (802.1Q): the port carries **several** VLANs, each frame carrying a 4-byte **tag** with the VLAN number. It is used between two switches, or towards a router or a hypervisor.

```text
interface Gi0/5
 switchport mode access
 switchport access vlan 10
!
interface Gi0/24
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,99
 switchport trunk native vlan 999
```

> [!WARNING]
> The **native VLAN** travels untagged on a trunk. Keep it on an unused VLAN (999 here) to prevent double-tagging attacks (*VLAN hopping*).

## Inter-VLAN routing

Two methods:

1. **Router on a stick**: a router or firewall connected by a trunk, with one sub-interface per VLAN (`eth0.10`, `eth0.20`).
2. **Layer 3 switch**: one virtual interface (SVI) per VLAN, with routing done by the switch itself. This performs much better.

On Linux:

```bash
sudo ip link add link eth0 name eth0.10 type vlan id 10
sudo ip addr add 10.0.10.1/24 dev eth0.10
sudo ip link set eth0.10 up
```

## VLANs and virtualization

Hypervisors handle VLANs:

- **Proxmox**: a *VLAN aware* Linux bridge, then a *VLAN Tag* on each VM's network adapter;
- **VMware Workstation**: separate virtual networks (VMnet), in place of real VLANs;
- **VirtualBox**: named “internal networks”, to isolate the VMs of a lab.

## Spanning Tree (STP)

Loops between switches cause **broadcast storms**, which bring down the whole network within seconds. **STP** (802.1D, then RSTP 802.1w) automatically blocks redundant links and re-enables them if a link fails.

> [!TIP]
> Enable **BPDU Guard** on access ports: a home switch plugged in by a user will not be able to disrupt the topology.

> [!EXERCISE]
> A Proxmox VM must be in VLAN 20. Should the switch port connected to the Proxmox host be in access or trunk mode?

> [!SOLUTION]
> **Trunk**, allowing at least VLAN 20, because the host runs VMs from several VLANs. On the Proxmox side, use a *VLAN aware* bridge with tag 20 on the VM's adapter.
