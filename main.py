import argparse
from getpass import getpass
import json
import sys
from uuid import uuid4

from crud_operations import Change, OPTIONS, READS
from engine import batch, proofs, targets
from inventory import load_inventory, LINUX
from storage import put, records

if LINUX:
    import linux_lab
    OPTIONS = {name: value for name, value in OPTIONS.items() if name in linux_lab.CHANGES}
    READS = {name: value for name, value in READS.items() if name in linux_lab.READS}


def print_json(value):
    print(json.dumps(value, indent=2, ensure_ascii=True))


def select():
    devices = load_inventory()
    print("Devices:", ", ".join(devices))
    answer = input("Enter device names separated by spaces, or all: ").split()
    return answer


def run(action, names, resource=None, values=None):
    if action == "read":
        return batch(targets(names, READS[resource][0]), "read", resource=resource)
    if action != "change":
        return batch(targets(names), action)
    change = Change.model_validate(dict(values, operation=resource))
    selected = targets(names, OPTIONS[resource][0])
    report = batch(selected, "preview", change=change)
    print_json(report)
    proof = proofs(report)
    if len(proof) != len(selected):
        return {"status": "failed", "error": "A target could not be previewed"}
    identifier = uuid4().hex
    if input("Type APPLY to confirm the commands: ") != "APPLY":
        cancelled = {"status": "cancelled", "operation": resource, "results": {}, "total": len(selected)}
        put("job", identifier, cancelled)
        return cancelled
    return batch(targets([device.name for device in selected], OPTIONS[resource][0]), "execute",
                 job_id=identifier, change=change, confirmed=proof)


def menu():
    actions = {
        "2": ("test", None), "3": ("change", "create"), "4": ("read", None),
        "5": ("change", "update"), "6": ("change", "delete"), "7": ("backup", None),
        "9": ("change", None),
    }
    while True:
        print("\nAUTOMATED NETWORK MANAGEMENT\n"
              "1. List Devices\n2. Test Connections\n3. Create Resource\n4. Read Device Information\n"
              "5. Update Resource\n6. Delete Resource\n7. Backup Configuration\n8. Operation History\n"
              "9. Multi-Device Operation\n0. Exit")
        try:
            choice = input("> ").strip()
            if choice == "0":
                return 0
            if choice == "1":
                print_json([device.public() for device in load_inventory().values()])
                continue
            if choice == "8":
                print_json(records("job", limit=20))
                continue
            action, category = actions[choice]
            names = select()
            if choice == "9":
                action = input("Enter test, read, backup, or change: ").strip()
                if action not in {"test", "read", "backup", "change"}:
                    raise ValueError("Unknown batch operation")
            resource = None
            values = {}
            if action in {"change", "read"}:
                selection = OPTIONS if action == "change" else READS
                chosen = targets(names)
                eligible = [key for key, descriptor in selection.items()
                            if (category is None or key.startswith(category + "-"))
                            and (any(device.role in descriptor[0] for device in chosen) if names == ["all"]
                                 else all(device.role in descriptor[0] for device in chosen))]
                print("Available:", ", ".join(eligible))
                resource = input("Operation: ").strip()
                if resource not in eligible:
                    raise ValueError("Choose an available operation")
                if action == "change":
                    for field in OPTIONS[resource][1]:
                        if field == "credential":
                            values[field] = getpass("Account secret: ")
                        elif field == "address":
                            selected = targets(names, OPTIONS[resource][0])
                            if len(selected) == 1:
                                values[field] = input(f"Address / prefix for {selected[0].name}: ").strip()
                            else:
                                values["addresses"] = {
                                    device.name: input(f"Address / prefix for {device.name}: ").strip()
                                    for device in selected
                                }
                        else:
                            values[field] = input(f"{field}: ").strip()
            print_json(run(action, names, resource, values))
        except EOFError:
            return 0
        except KeyError:
            print("Choose a menu item.")
        except ValueError:
            print("Check your inventory, device selection, and operation parameters.")


def parse():
    parser = argparse.ArgumentParser(description="Operate the selected network lab over SSH")
    sub = parser.add_subparsers(dest="action")
    devices = sub.add_parser("devices")
    device_sub = devices.add_subparsers(dest="verb", required=True)
    device_sub.add_parser("list")
    test = device_sub.add_parser("test")
    readers = sub.add_parser("read")
    readers.add_argument("resource", choices=READS)
    changes = sub.add_parser("change")
    changes.add_argument("resource", choices=OPTIONS)
    changes.add_argument("--params", help="JSON object of operation parameters. Account secrets are prompted.")
    backup = sub.add_parser("backup")
    sub.add_parser("history")
    for command in (test, readers, changes, backup):
        group = command.add_mutually_exclusive_group(required=True)
        group.add_argument("--devices", nargs="+")
        group.add_argument("--all", action="store_true")
    return parser.parse_args()


def main():
    args = parse()
    if not args.action:
        return menu()
    try:
        if args.action == "history":
            print_json(records("job", limit=20))
            return 0
        if args.action == "devices" and args.verb == "list":
            print_json([device.public() for device in load_inventory().values()])
            return 0
        action = "test" if args.action == "devices" else args.action
        resource = getattr(args, "resource", None)
        values = json.loads(args.params or "{}") if action == "change" else None
        if action == "change":
            if not isinstance(values, dict) or "credential" in values or "operation" in values:
                raise ValueError("Invalid parameter names")
            if "credential" in OPTIONS[resource][1]:
                values["credential"] = getpass("Account secret: ")
        report = run(action, ["all"] if args.all else args.devices, resource, values)
        print_json(report)
        return 0 if report["status"] in {"passed", "cancelled"} else 1
    except (ValueError, EOFError, KeyboardInterrupt):
        print("Operation stopped. Check your inventory, selection, and parameters.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
