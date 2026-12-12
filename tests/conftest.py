import pytest


def pytest_addoption(parser):
    parser.addoption("--live", action="store_true", help="Run named destructive tests on the dedicated Cisco lab")


def pytest_collection_modifyitems(config, items):
    if not config.getoption("--live"):
        for item in items:
            if "live" in item.keywords:
                item.add_marker(pytest.mark.skip(reason="requires --live and the prepared EVE-NG lab"))
