"""Create first-use Cisco console instructions and matching local inventory."""
from pathlib import Path
import secrets
import string
import sys

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from inventory import ROOT, load_inventory


def secret():
    alphabet = string.ascii_letters + string.digits
    return "N7" + "".join(secrets.choice(alphabet) for _ in range(30))


def main():
    local = ROOT / "devices.yaml"
    base = ROOT / "devices.example.yaml"
    if local.exists() and any(
        item.password.get_secret_value() != "REPLACE_ME" or item.secret.get_secret_value() != "REPLACE_ME"
        for item in load_inventory(local).values()
    ):
        raise SystemExit("Local credentials are already configured. Existing files were preserved.")
    staging = ROOT / ".state" / "bootstrap"
    staging.mkdir(parents=True, exist_ok=True)
    inventory = yaml.safe_load(base.read_text(encoding="utf-8"))
    for device in inventory["devices"]:
        device["password"], device["secret"] = secret(), secret()
        template = ROOT / "eve-ng" / "device-configurations" / (device["name"] + ".ios.txt")
        content = template.read_text(encoding="utf-8").replace(
            "__ENABLE_SECRET__", device["secret"]
        ).replace("__LOGIN_SECRET__", device["password"])
        (staging / template.name).write_text(content, encoding="ascii")
    temporary = staging / "devices.next"
    temporary.write_text(yaml.safe_dump(inventory, sort_keys=False), encoding="utf-8")
    load_inventory(temporary)
    temporary.replace(local)
    print("Created local device credentials and per-device console instructions in .state/bootstrap.")


if __name__ == "__main__":
    main()
