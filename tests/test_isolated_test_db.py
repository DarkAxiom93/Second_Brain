"""Exact Docker ownership decisions for isolated Full verification."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from scripts import isolated_test_db as isolated


def state() -> dict[str, object]:
    run = "a" * 32
    return {
        "run": run,
        "container_name": f"cp127-isolated-{run}",
        "volume_name": f"cp127-isolated-{run}-data",
        "volume_mountpoint": "/private/test-volume",
        "container_id": "b" * 64,
        "image_id": "sha256:" + "c" * 64,
        "role": f"cp127_{run}",
        "password": "fixture-secret",
        "port": "49152",
        "postmaster_start": "fixture-start",
        "phase": "ready",
    }


def resources(manifest: dict[str, object]) -> tuple[dict, dict]:
    volume = {
        "Name": manifest["volume_name"],
        "Mountpoint": manifest["volume_mountpoint"],
        "Labels": {isolated.LABEL: manifest["run"]},
    }
    container = {
        "Id": manifest["container_id"],
        "Name": "/" + str(manifest["container_name"]),
        "Image": manifest["image_id"],
        "Config": {"Labels": {isolated.LABEL: manifest["run"]}},
        "Mounts": [
            {
                "Type": "volume",
                "Name": manifest["volume_name"],
                "Destination": "/var/lib/postgresql/data",
            }
        ],
        "NetworkSettings": {
            "Ports": {
                "5432/tcp": [{"HostIp": "127.0.0.1", "HostPort": manifest["port"]}]
            }
        },
        "State": {"Running": True},
    }
    return volume, container


def setup(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> tuple[Path, dict, dict, dict, list]:
    manifest = state()
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    volume, container = resources(manifest)
    calls: list = []

    def inspect(kind: str, name: str) -> dict | None:
        calls.append(("inspect", kind, name))
        return volume if kind == "volume" else container

    monkeypatch.setattr(isolated, "inspect", inspect)
    monkeypatch.setattr(isolated, "assert_database", lambda _state: None)
    return path, manifest, volume, container, calls


def test_wrong_endpoint_and_substituted_identity_refuse_cleanup(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path, _manifest, volume, container, calls = setup(tmp_path, monkeypatch)
    monkeypatch.setattr(isolated, "docker", lambda *args: calls.append(args))
    container["NetworkSettings"]["Ports"]["5432/tcp"][0]["HostPort"] = "5433"
    with pytest.raises(isolated.IsolationError, match="endpoint"):
        isolated.cleanup(path)
    container["NetworkSettings"]["Ports"]["5432/tcp"][0]["HostPort"] = "49152"
    volume["Mountpoint"] = "/substituted-volume"
    with pytest.raises(isolated.IsolationError, match="mountpoint"):
        isolated.cleanup(path)
    assert not any(call[0] in {"rm", "volume"} for call in calls)
    assert path.exists()


def test_interrupted_provisioning_and_failed_cleanup_retain_evidence(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path, manifest, _volume, _container, calls = setup(tmp_path, monkeypatch)
    manifest["phase"] = "volume_created"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(isolated.IsolationError, match="incomplete"):
        isolated.cleanup(path)
    assert not any(call[0] == "inspect" for call in calls)
    manifest["phase"] = "ready"
    path.write_text(json.dumps(manifest), encoding="utf-8")

    def fail_remove(*args: str) -> str:
        calls.append(args)
        raise isolated.IsolationError("container removal failed")

    monkeypatch.setattr(isolated, "docker", fail_remove)
    with pytest.raises(isolated.IsolationError, match="removal failed"):
        isolated.cleanup(path)
    assert calls[-1][0] == "rm"
    assert path.exists()


def test_wrong_database_url_and_run_manifest_are_rejected(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path, manifest, _volume, container, _calls = setup(tmp_path, monkeypatch)
    parsed = isolated.make_url(isolated.url(manifest))
    assert parsed.database == isolated.DATABASE
    assert parsed.port == 49152
    assert parsed.password == "fixture-secret"
    container["Id"] = "d" * 64
    with pytest.raises(isolated.IsolationError, match="substituted"):
        isolated.verify(path)
    manifest["container_name"] = "unrelated"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(isolated.IsolationError, match="name mismatch"):
        isolated.verify(path)
