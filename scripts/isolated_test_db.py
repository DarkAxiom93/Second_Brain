"""Provision and verify one disposable, independently identified CP127 database."""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import subprocess
import sys
import time
import uuid
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url

IMAGE = "pgvector/pgvector:0.8.5-pg16-bookworm"
DATABASE = "second_brain_test"
LABEL = "org.second-brain.cp127.run"
NAME = re.compile(r"cp127-isolated-([0-9a-f]{32})\Z")


class IsolationError(RuntimeError):
    pass


def docker(*args: str) -> str:
    result = subprocess.run(
        ["docker", *args], capture_output=True, text=True, check=False
    )
    if result.returncode:
        raise IsolationError("Docker operation failed; exact run evidence retained")
    return result.stdout.strip()


def inspect(kind: str, name: str) -> dict[str, object] | None:
    result = subprocess.run(
        ["docker", "inspect", f"--type={kind}", name],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode:
        return None
    rows = json.loads(result.stdout)
    if len(rows) != 1:
        raise IsolationError("ambiguous Docker inspection")
    return rows[0]


def save(path: Path, state: dict[str, object]) -> None:
    pending = path.with_suffix(".pending")
    with pending.open("x", encoding="utf-8") as stream:
        json.dump(state, stream)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(pending, path)


def load(path: Path) -> dict[str, object]:
    state = json.loads(path.read_text(encoding="utf-8"))
    run = state.get("run")
    if not isinstance(run, str) or not NAME.fullmatch(f"cp127-isolated-{run}"):
        raise IsolationError("invalid run manifest")
    if state.get("container_name") != f"cp127-isolated-{run}":
        raise IsolationError("container name mismatch")
    if state.get("volume_name") != f"cp127-isolated-{run}-data":
        raise IsolationError("volume name mismatch")
    return state


def assert_volume(state: dict[str, object]) -> None:
    volume = inspect("volume", str(state["volume_name"]))
    if volume is None or volume.get("Name") != state["volume_name"]:
        raise IsolationError("test volume missing or substituted")
    if volume.get("Labels", {}).get(LABEL) != state["run"]:
        raise IsolationError("test volume ownership label mismatch")
    if volume.get("Mountpoint") != state.get("volume_mountpoint"):
        raise IsolationError("test volume mountpoint mismatch")


def assert_container(state: dict[str, object]) -> dict[str, object]:
    container = inspect("container", str(state["container_name"]))
    if container is None or container.get("Id") != state.get("container_id"):
        raise IsolationError("test container missing or substituted")
    if container.get("Name") != "/" + str(state["container_name"]):
        raise IsolationError("test container name mismatch")
    if container.get("Config", {}).get("Labels", {}).get(LABEL) != state["run"]:
        raise IsolationError("test container ownership label mismatch")
    if container.get("Image") != state["image_id"]:
        raise IsolationError("test container image mismatch")
    mounts = container.get("Mounts", [])
    if len(mounts) != 1 or any(
        mount.get("Type") != "volume"
        or mount.get("Name") != state["volume_name"]
        or mount.get("Destination") != "/var/lib/postgresql/data"
        for mount in mounts
    ):
        raise IsolationError("test container storage mismatch")
    bindings = container.get("NetworkSettings", {}).get("Ports", {}).get("5432/tcp")
    if (
        not isinstance(bindings, list)
        or len(bindings) != 1
        or bindings[0].get("HostIp") != "127.0.0.1"
        or str(bindings[0].get("HostPort")) != str(state.get("port"))
        or str(state.get("port")) == "5433"
    ):
        raise IsolationError("test container endpoint mismatch")
    return container


def url(state: dict[str, object]) -> str:
    return URL.create(
        "postgresql+psycopg",
        username=str(state["role"]),
        password=str(state["password"]),
        host="127.0.0.1",
        port=int(str(state["port"])),
        database=DATABASE,
    ).render_as_string(hide_password=False)


def assert_database(state: dict[str, object]) -> None:
    parsed = make_url(url(state))
    if parsed.host != "127.0.0.1" or parsed.port == 5433 or parsed.database != DATABASE:
        raise IsolationError("test URL target mismatch")
    engine = create_engine(url(state), connect_args={"connect_timeout": 2})
    try:
        with engine.connect() as connection:
            identity = connection.execute(
                text(
                    "SELECT current_database(), current_user, "
                    "pg_postmaster_start_time()"
                )
            ).one()
            if identity[0] != DATABASE or identity[1] != state["role"]:
                raise IsolationError("live test database or role mismatch")
            if state.get("postmaster_start") != str(identity[2]):
                raise IsolationError("test PostgreSQL lifecycle changed")
    finally:
        engine.dispose()


def start(path: Path) -> None:
    if path.exists():
        raise IsolationError("run manifest already exists")
    run = uuid.uuid4().hex
    name = f"cp127-isolated-{run}"
    volume_name = f"{name}-data"
    if (
        inspect("container", name) is not None
        or inspect("volume", volume_name) is not None
    ):
        raise IsolationError("run identity collision")
    state: dict[str, object] = {
        "run": run,
        "container_name": name,
        "volume_name": volume_name,
        "role": f"cp127_{run}",
        "password": secrets.token_urlsafe(48),
        "image_id": docker("image", "inspect", IMAGE, "--format", "{{.Id}}"),
        "phase": "intent",
    }
    save(path, state)
    docker("volume", "create", "--label", f"{LABEL}={run}", volume_name)
    volume = inspect("volume", volume_name)
    if volume is None or volume.get("Labels", {}).get(LABEL) != run:
        raise IsolationError("created volume identity mismatch")
    state["volume_mountpoint"] = volume["Mountpoint"]
    state["phase"] = "volume_created"
    save(path, state)
    env_file = path.with_suffix(".env")
    try:
        with env_file.open("x", encoding="utf-8") as stream:
            stream.write(f"POSTGRES_DB={DATABASE}\n")
            stream.write(f"POSTGRES_USER={state['role']}\n")
            stream.write(f"POSTGRES_PASSWORD={state['password']}\n")
        container_id = docker(
            "create",
            "--name",
            name,
            "--label",
            f"{LABEL}={run}",
            "--env-file",
            str(env_file),
            "-p",
            "127.0.0.1::5432",
            "-v",
            f"{volume_name}:/var/lib/postgresql/data",
            IMAGE,
        )
    finally:
        env_file.unlink(missing_ok=True)
    container = inspect("container", name)
    if container is None or container.get("Id") != container_id:
        raise IsolationError("created container identity mismatch")
    state["container_id"] = container_id
    state["phase"] = "container_created"
    save(path, state)
    assert_volume(state)
    docker("start", container_id)
    container = inspect("container", name)
    if container is None:
        raise IsolationError("started container disappeared")
    binding = container.get("NetworkSettings", {}).get("Ports", {}).get("5432/tcp")
    if not isinstance(binding, list) or len(binding) != 1:
        raise IsolationError("test port assignment ambiguous")
    state["port"] = binding[0].get("HostPort")
    state["phase"] = "started"
    save(path, state)
    assert_container(state)
    for _ in range(60):
        try:
            engine = create_engine(url(state), connect_args={"connect_timeout": 2})
            try:
                with engine.connect() as connection:
                    identity = connection.execute(
                        text(
                            "SELECT current_database(), current_user, "
                            "pg_postmaster_start_time()"
                        )
                    ).one()
                    if identity[0] != DATABASE or identity[1] != state["role"]:
                        raise IsolationError("new database identity mismatch")
                    state["postmaster_start"] = str(identity[2])
                    state["phase"] = "ready"
                    save(path, state)
                    print("isolated test PostgreSQL ready")
                    return
            finally:
                engine.dispose()
        except IsolationError:
            raise
        except Exception:
            time.sleep(1)
    raise IsolationError("isolated PostgreSQL did not become ready")


def verify(path: Path) -> dict[str, object]:
    state = load(path)
    if state.get("phase") != "ready":
        raise IsolationError("test instance is not ready")
    assert_volume(state)
    assert_container(state)
    assert_database(state)
    return state


def cleanup(path: Path) -> None:
    state = load(path)
    # Partial provisioning remains as evidence unless both exact IDs were recorded.
    if state.get("phase") != "ready" or not state.get("container_id"):
        raise IsolationError("incomplete ownership evidence retained")
    assert_volume(state)
    container = assert_container(state)
    if container.get("State", {}).get("Running"):
        assert_database(state)
    docker("rm", "-f", str(state["container_id"]))
    if inspect("container", str(state["container_name"])) is not None:
        raise IsolationError("test container still exists; volume retained")
    assert_volume(state)
    docker("volume", "rm", str(state["volume_name"]))
    if inspect("volume", str(state["volume_name"])) is not None:
        raise IsolationError("test volume still exists")
    path.unlink()
    print("isolated test PostgreSQL cleaned")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "action", choices=("start", "verify", "url", "container", "cleanup")
    )
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    try:
        if args.action == "start":
            start(args.manifest)
        elif args.action == "cleanup":
            cleanup(args.manifest)
        else:
            state = verify(args.manifest)
            if args.action == "url":
                print(url(state))
            elif args.action == "container":
                print(state["container_id"])
            else:
                print("isolated test PostgreSQL verified")
        return 0
    except (IsolationError, OSError, ValueError, KeyError):
        print(
            "isolated test PostgreSQL refused; exact evidence retained", file=sys.stderr
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
