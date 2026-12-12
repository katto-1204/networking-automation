from dataclasses import dataclass
from ipaddress import IPv4Interface, IPv4Network, IPv4Address
import re

from pydantic import BaseModel, ConfigDict, Field, SecretStr

from inventory import Device, interface_name

ROUTERS = ("router",)
SWITCHES = ("switch",)
ALL = (*ROUTERS, *SWITCHES)
OPTIONS = {
    "create-loopback": (ROUTERS, ("interface", "address")),
    "create-vlan": (SWITCHES, ("vlan", "name")),
    "create-route": (ROUTERS, ("prefix", "next_hop")),
    "create-ospf-network": (ROUTERS, ("prefix", "process", "area")),
    "create-user": (ALL, ("name", "credential")),
    "update-address": (ROUTERS, ("interface", "address")),
    "update-description": (ALL, ("interface", "description")),
    "update-state": (ALL, ("interface", "enabled")),
    "update-vlan": (SWITCHES, ("vlan", "name")),
    "update-ospf-cost": (ROUTERS, ("interface", "cost")),
    "delete-loopback": (ROUTERS, ("interface",)),
    "delete-vlan": (SWITCHES, ("vlan",)),
    "delete-route": (ROUTERS, ("prefix", "next_hop")),
    "delete-ospf-network": (ROUTERS, ("prefix", "process", "area")),
    "delete-user": (ALL, ("name",)),
}
READS = {
    "interfaces": (ALL, "show ip interface brief"),
    "descriptions": (ALL, "show interfaces description"),
    "routes": (ROUTERS, "show ip route"),
    "vlans": (SWITCHES, "show vlan brief"),
    "running": (ALL, "show running-config"),
    "startup": (ALL, "show startup-config"),
    "ospf": (ROUTERS, "show ip ospf"),
    "version": (ALL, "show version"),
    "uptime": (ALL, "show version | include uptime"),
    "users": (ALL, "show running-config | include ^username"),
    "ssh": (ALL, "show ip ssh"),
}
LOOPBACK_NETWORK = IPv4Network("10.10.0.0/16")
TRANSIT = IPv4Network("10.0.12.0/30")
PROTECTED_USERS = {"admin", "administrator", "root", "cisco", "netadmin"}


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid")
    operation: str
    interface: str | None = None
    address: IPv4Interface | None = None
    addresses: dict[str, IPv4Interface] | None = None
    prefix: IPv4Network | None = None
    next_hop: IPv4Address | None = None
    vlan: int | None = Field(default=None, ge=2, le=4094)
    name: str | None = Field(default=None, pattern=r"^[A-Za-z][A-Za-z0-9_.-]{0,31}$")
    description: str | None = Field(default=None, pattern=r"^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$")
    enabled: bool | None = None
    credential: SecretStr | None = None
    process: int | None = Field(default=None, ge=1, le=65535)
    area: int | None = Field(default=None, ge=0, le=4294967295)
    cost: int | None = Field(default=None, ge=1, le=65535)

    def for_devices(self, devices):
        names = {device.name for device in devices}
        if self.addresses is None:
            if self.address and len(names) > 1:
                raise ValueError("Provide a distinct address for each selected device")
            return dict.fromkeys(names, self)
        if self.operation not in {"create-loopback", "update-address"} or self.address or set(self.addresses) != names:
            raise ValueError("Provide exactly one address per selected device")
        if len({address.ip for address in self.addresses.values()}) != len(names):
            raise ValueError("Each device must have a distinct address")
        fields = self.model_dump(exclude_unset=True, exclude={"addresses"})
        return {name: Change.model_validate(dict(fields, address=address)) for name, address in self.addresses.items()}


def config_sections(output: str) -> dict[str, set[str]]:
    sections: dict[str, set[str]] = {}
    header = None
    for line in output.splitlines():
        trimmed = line.strip()
        if not trimmed or trimmed.startswith("!"):
            header = None
            continue
        if line[0].isspace():
            if header is not None:
                sections[header].add(trimmed)
        else:
            header = trimmed
            sections.setdefault(header, set())
    return sections


@dataclass(frozen=True)
class Plan:
    commands: tuple[str, ...]
    header: str
    present: bool = True
    line: str | None = None
    pattern: str | None = None
    # IOS can omit default commands such as no shutdown in the running config.
    absent_line: str | None = None
    persistent: bool = True

    def matches(self, output: str) -> bool:
        sections = config_sections(output)
        headers = [(key, value) for key, value in sections.items()
                   if (re.fullmatch(self.pattern, key) if self.pattern else key == self.header)]
        if self.line is None:
            if not self.present:
                return not headers
            if self.absent_line:
                return bool(headers) and all(self.absent_line not in lines for _, lines in headers)
            return bool(headers)
        return bool(headers) and all((self.line in lines) == self.present for _, lines in headers)


def build_plan(device: Device, change: Change, running: str) -> Plan:
    op = change.operation
    if op not in OPTIONS or device.role not in OPTIONS[op][0]:
        raise ValueError("Operation is unavailable for this device")
    fields = set(OPTIONS[op][1])
    if any(getattr(change, field) is None for field in fields) or change.model_fields_set - fields - {"operation"}:
        raise ValueError("Expected parameters: " + ", ".join(OPTIONS[op][1]))
    sections = config_sections(running)
    if change.interface:
        interface = interface_name(change.interface)
        header = f"interface {interface}"
        loopback = interface.startswith("Loopback")
        if interface == device.management_interface or (
            not loopback and interface not in device.lab_interfaces
        ) or any(line.startswith(f"ip address {device.host} ") for line in sections.get(header, ())):
            raise ValueError("Protected or unlisted lab interface")
        if op == "create-loopback":
            if not loopback or header in sections:
                raise ValueError("Choose an unused loopback interface")
        elif header not in sections:
            raise ValueError("Interface does not exist")
        if op == "delete-loopback":
            if not loopback:
                raise ValueError("Only loopbacks can be deleted")
            return Plan((f"no {header}",), header, False)
        if change.address:
            pool = LOOPBACK_NETWORK if loopback else TRANSIT
            if not change.address.network.subnet_of(pool):
                raise ValueError(f"Address and mask must fit the lab pool {pool}")
            network = change.address.network
            if network.prefixlen < 31 and change.address.ip in {network.network_address, network.broadcast_address}:
                raise ValueError("Use a host address within the subnet")
            address = change.address.ip
            if any(other != header and any(line.startswith(f"ip address {address} ") for line in lines)
                   for other, lines in sections.items()):
                raise ValueError("This address is already configured on another interface")
            line = f"ip address {address} {change.address.netmask}"
            return Plan((header, line), header, line=line)
        if op == "update-state":
            if change.enabled:
                return Plan((header, "no shutdown"), header, absent_line="shutdown")
            return Plan((header, "shutdown"), header, line="shutdown")
        line = f"description {change.description}" if op == "update-description" else f"ip ospf cost {change.cost}"
        return Plan((header, line), header, line=line)
    if change.vlan:
        vlan = change.vlan
        if vlan == device.management_vlan or vlan in {1, 100, 1002, 1003, 1004, 1005}:
            raise ValueError("Protected VLAN")
        if not {"vtp mode transparent", "vtp mode off"} & sections.keys():
            raise ValueError("VLAN changes require an isolated switch in VTP transparent or off mode")
        header = f"vlan {vlan}"
        if op == "delete-vlan":
            if any(f"switchport access vlan {vlan}" in lines or f"switchport voice vlan {vlan}" in lines
                   for lines in sections.values()) or f"interface Vlan{vlan}" in sections:
                raise ValueError("A configured interface uses this VLAN")
            return Plan((f"no {header}",), header, False, persistent=False)
        line = f"name {change.name}"
        return Plan((header, line), header, line=line, persistent=False)
    if change.prefix:
        prefix = change.prefix
        if not prefix.subnet_of(LOOPBACK_NETWORK):
            raise ValueError("Change only lab routes in 10.10.0.0/16")
        if change.next_hop:
            if change.next_hop not in tuple(TRANSIT.hosts()):
                raise ValueError("Use a next hop on 10.0.12.0/30")
            line = f"ip route {prefix.network_address} {prefix.netmask} {change.next_hop}"
            return Plan((f"no {line}" if op == "delete-route" else line,), line, op != "delete-route")
        header = f"router ospf {change.process}"
        line = f"network {prefix.network_address} {prefix.hostmask} area {change.area}"
        if op == "delete-ospf-network" and header not in sections:
            raise ValueError("OSPF process does not exist")
        return Plan((header, f"no {line}" if op == "delete-ospf-network" else line),
                    header, op != "delete-ospf-network", line=line)
    name = change.name
    if name.casefold() in PROTECTED_USERS | {device.username.casefold()} or not name.startswith("lab-"):
        raise ValueError("Use an unprotected account beginning with lab-")
    pattern = rf"username {re.escape(name)}(?: .+)?"
    exists = any(re.fullmatch(pattern, key, re.IGNORECASE) for key in sections)
    if op == "delete-user":
        return Plan((f"no username {name}",), "", False, pattern=pattern)
    secret = change.credential.get_secret_value()
    if not re.fullmatch(r"[A-Za-z0-9!@#^_.-]{16,64}", secret):
        raise ValueError("Use 16–64 characters from A–Z, a–z, digits and !@#^_.-")
    if exists:
        raise ValueError("Account already exists")
    return Plan((f"username {name} privilege 15 secret 0 {secret}",), "", pattern=pattern)
