from ipaddress import IPv4Address, ip_network
from pathlib import Path
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator, model_validator
import yaml

ROOT = Path(__file__).resolve().parent
LINUX = (ROOT / ".state/containerlab.active").is_file()
PROFILE = ROOT / ".state/containerlab" if LINUX else ROOT
LAB = ip_network("192.168.56.0/24")
INTERFACE = r"(?:Loopback\d{1,4}|GigabitEthernet\d+(?:/\d+){1,2}|Vlan\d{1,4})"


def interface_name(value: str) -> str:
    if not re.fullmatch(INTERFACE, value):
        raise ValueError("Use a full IOS interface name such as Loopback220")
    return value


class Device(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(pattern=r"^[A-Z][A-Z0-9-]{0,29}$")
    role: Literal["router", "switch"]
    device_type: Literal["cisco_ios", "linux"] = "cisco_ios"
    host: IPv4Address
    port: int = Field(default=22, ge=1, le=65535)
    username: str = Field(pattern=r"^[A-Za-z0-9_.-]{1,32}$")
    password: SecretStr
    secret: SecretStr
    management_interface: str
    management_vlan: int = Field(default=1, ge=1, le=4094)
    lab_interfaces: list[str] = Field(default_factory=list)

    @field_validator("host")
    @classmethod
    def lab_address(cls, address):
        if str(address) == "127.0.0.1":
            return address
        if address not in LAB or not 11 <= address.packed[-1] <= 99:
            raise ValueError("Use a host-only lab device address from 192.168.56.11 through .99")
        return address

    @model_validator(mode="after")
    def validate_interfaces(self):
        if self.device_type == "linux":
            expected = {"R1": ("router", 2221), "R2": ("router", 2222), "SW1": ("switch", 2223)}
            if str(self.host) != "127.0.0.1" or expected.get(self.name) != (self.role, self.port) or self.management_interface != "eth0" or self.lab_interfaces != ["eth1", "eth2"]:
                raise ValueError("Invalid Containerlab device")
            return self
        if self.host not in LAB:
            raise ValueError("Invalid IOS address")
        for interface in [self.management_interface, *self.lab_interfaces]:
            interface_name(interface)
        if self.management_interface in self.lab_interfaces:
            raise ValueError("Management interface cannot be a lab interface")
        if self.role == "switch" and self.management_interface != f"Vlan{self.management_vlan}":
            raise ValueError("Switch management interface must match the management VLAN")
        return self

    def public(self):
        return self.model_dump(mode="json", exclude={"password", "secret", "username"})


class Inventory(BaseModel):
    model_config = ConfigDict(extra="forbid")
    devices: list[Device] = Field(min_length=1, max_length=25)


def load_inventory(path=PROFILE / "devices.yaml") -> dict[str, Device]:
    try:
        raw = yaml.safe_load(path.read_text(encoding="utf-8-sig"))
        devices = Inventory.model_validate(raw).devices
    except (OSError, ValueError, yaml.YAMLError) as exc:
        raise ValueError("Inventory could not be loaded. Check fields, addresses, and YAML syntax.") from None
    if len({device.name for device in devices}) != len(devices):
        raise ValueError("Duplicate device names")
    if len({(device.host, device.port if device.device_type == "linux" else 0) for device in devices}) != len(devices):
        raise ValueError("Duplicate device addresses")
    return {device.name: device for device in devices}
