from pathlib import Path
import readiness
from inventory import load_inventory
from paramiko import RSAKey

def test_lab_check_per_device(tmp_path, monkeypatch):
    inventory = load_inventory(Path(__file__).parents[1] / "devices.example.yaml")
    monkeypatch.setattr(readiness, "load_inventory", lambda: inventory)
    monkeypatch.setattr(readiness, "responds", lambda endpoint: endpoint[0].endswith(".21"))
    path = tmp_path / "keys"
    key = RSAKey.generate(1024)
    path.write_text("192.168.56.22 ssh-rsa " + key.get_base64() + "\n")
    report = readiness.inspect_lab(path)
    assert report["eve"] is False
    rows = {d["name"]: d for d in report["devices"]}
    assert rows["R1"] == dict(name="R1", answered=True, pinned=False, configured=False)
    assert rows["R2"] == dict(name="R2", answered=False, pinned=True, configured=False)
    assert "REPLACE_ME" not in str(report)


def test_lab_check_no_key_file(tmp_path, monkeypatch):
    monkeypatch.setattr(readiness, "responds", lambda endpoint: False)
    report = readiness.inspect_lab(tmp_path / "missing")
    assert all(row["pinned"] is False for row in report["devices"])
