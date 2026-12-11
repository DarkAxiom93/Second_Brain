"""CP128 controlled launcher acceptance without touching the real Desktop."""

from __future__ import annotations

import json
import os
import secrets
import shutil
import socket
import subprocess
import time
from pathlib import Path

from tests.powershell import run_powershell
from tests.test_windows_launcher import (
    MODULE,
    SHORTCUTS,
    START,
    STOP,
    fake_repo,
    ps_literal,
)


def listener_open(port: int) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.2):
            return True
    except OSError:
        return False


def controlled_launcher(
    tmp_path: Path, *, rollback_frontend: bool = False
) -> tuple[Path, dict[str, str], Path]:
    """Use the real launcher logic with controlled HTTP children and a fake DB."""

    assert not listener_open(8000) and not listener_open(5173)
    repo = fake_repo(tmp_path)
    scripts = repo / "scripts"
    browser_marker = tmp_path / "browser-ready.marker"
    environment = os.environ.copy()
    overrides = (
        "\nfunction Assert-Prerequisites($Context) {}\n"
        "function Assert-DatabaseIdentity($Context) {}\n"
        "function Get-DatabaseContainerIdentity($Context) {\n"
        " return [pscustomobject]@{id='controlled-db';running=$true;"
        "health='healthy';started_utc='2026-01-01T00:00:00Z';"
        "finished_utc='2025-12-31T00:00:00Z';restart_count=0}\n}\n"
        "function Open-LauncherBrowser {\n"
        " if(-not(Invoke-HttpProbe 'http://127.0.0.1:8000/ready') -or "
        "-not(Invoke-HttpProbe 'http://127.0.0.1:5173/') -or "
        "-not(Invoke-HttpProbe 'http://127.0.0.1:5173/api/ready')){"
        "throw 'browser was attempted before readiness'}\n"
        f" [IO.File]::WriteAllText({ps_literal(browser_marker)},'ready')\n"
        " return $true\n}\nExport-ModuleMember -Function *\n"
    )
    if rollback_frontend:
        overrides += (
            "function Wait-HttpProbe([string]$Uri,[int]$Attempts=30) {\n"
            " for($i=0;$i -lt 20;$i++){"
            "if(Invoke-HttpProbe $Uri){return ($Uri -ne 'http://127.0.0.1:5173/')}"
            ";Start-Sleep -Milliseconds 100}\n return $false\n}\n"
            "Export-ModuleMember -Function Wait-HttpProbe\n"
        )
    (scripts / MODULE.name).write_text(
        MODULE.read_text(encoding="utf-8") + overrides, encoding="utf-8"
    )
    shutil.copy2(START, scripts / START.name)
    shutil.copy2(STOP, scripts / STOP.name)
    server = tmp_path / "controlled-http.py"
    cleanup_sentinel = tmp_path / "controlled-owner.token"
    cleanup_token = secrets.token_hex(32)
    cleanup_sentinel.write_text(cleanup_token, encoding="ascii")
    environment["SECOND_BRAIN_TEST_CLEANUP_SENTINEL"] = str(cleanup_sentinel)
    environment["SECOND_BRAIN_TEST_CLEANUP_TOKEN"] = cleanup_token
    server.write_text(
        """import http.server, os, pathlib, sys, threading, time
port=int(sys.argv[1]); role=sys.argv[2]
sentinel=pathlib.Path(sys.argv[3]); token=sys.argv[4]
def watch_owner():
 while True:
  try:
   if sentinel.read_text(encoding='ascii') != token: os._exit(0)
  except OSError: os._exit(0)
  time.sleep(0.1)
threading.Thread(target=watch_owner,daemon=True).start()
class H(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if role=='api' and self.path=='/ready':
   code,kind,body=200,'application/json','{"status":"ready"}'
  elif role=='frontend' and self.path=='/':
   code,kind,body=200,'text/html',(
    '<title>Second Brain</title><div id="root"></div>'
    '<script src="/src/main.tsx"></script>'
   )
  elif role=='frontend' and self.path=='/api/ready':
   code,kind,body=200,'application/json','{"status":"ready"}'
  else: code,kind,body=404,'text/plain','missing'
  self.send_response(code); self.send_header('Content-Type',kind); self.end_headers()
  self.wfile.write(body.encode())
 def log_message(self,*args): pass
http.server.ThreadingHTTPServer(('127.0.0.1',port),H).serve_forever()
""",
        encoding="utf-8",
    )
    python = Path(__file__).parents[1] / ".venv" / "Scripts" / "python.exe"
    for role, port, filename in (
        ("api", 8000, "start-api.ps1"),
        ("frontend", 5173, "frontend-dev.ps1"),
    ):
        (scripts / filename).write_text(
            "param([string]$LauncherNonce,[string]$LauncherFingerprint)\n"
            f"& {ps_literal(python)} {ps_literal(server)} {port} {role} "
            f"{ps_literal(cleanup_sentinel)} {cleanup_token}\n",
            encoding="utf-8",
        )
    binary = tmp_path / "bin"
    binary.mkdir()
    (binary / "docker.cmd").write_text(
        '@echo off\r\nif /I "%1"=="info" exit /b 0\r\nexit /b 1\r\n',
        encoding="utf-8",
    )
    environment["PATH"] = str(binary) + os.pathsep + environment["PATH"]
    return repo, environment, browser_marker


def release_controlled_launcher(environment: dict[str, str]) -> None:
    """Signal only servers bound to this fixture's pre-created owner token."""

    sentinel = Path(environment["SECOND_BRAIN_TEST_CLEANUP_SENTINEL"])
    token = environment["SECOND_BRAIN_TEST_CLEANUP_TOKEN"]
    if sentinel.read_text(encoding="ascii") != token:
        raise AssertionError("controlled launcher cleanup identity changed")
    sentinel.unlink()


def run_launcher(path: Path, environment: dict[str, str], *args: str):
    return run_powershell(["-File", str(path), *args], env=environment)


def test_controlled_cleanup_requires_exact_precreated_owner_token(
    tmp_path: Path,
) -> None:
    sentinel = tmp_path / "controlled-owner.token"
    sentinel.write_text("expected", encoding="ascii")
    environment = {
        "SECOND_BRAIN_TEST_CLEANUP_SENTINEL": str(sentinel),
        "SECOND_BRAIN_TEST_CLEANUP_TOKEN": "substituted",
    }
    try:
        release_controlled_launcher(environment)
    except AssertionError as error:
        assert str(error) == "controlled launcher cleanup identity changed"
    else:
        raise AssertionError("substituted cleanup identity was accepted")
    assert sentinel.read_text(encoding="ascii") == "expected"


def test_interrupted_fixture_cleanup_signals_only_exact_owned_process(
    tmp_path: Path,
) -> None:
    sentinel = tmp_path / "controlled-owner.token"
    token = secrets.token_hex(32)
    sentinel.write_text(token, encoding="ascii")
    environment = {
        "SECOND_BRAIN_TEST_CLEANUP_SENTINEL": str(sentinel),
        "SECOND_BRAIN_TEST_CLEANUP_TOKEN": token,
    }
    watcher = subprocess.Popen(
        [
            str(Path(__file__).parents[1] / ".venv" / "Scripts" / "python.exe"),
            "-c",
            (
                "import os,pathlib,sys,time; p=pathlib.Path(sys.argv[1]);"
                "t=sys.argv[2];"
                "\nwhile True:"
                "\n try: current=p.read_text(encoding='ascii')"
                "\n except OSError: os._exit(0)"
                "\n if current != t: os._exit(0)"
                "\n time.sleep(0.05)"
            ),
            str(sentinel),
            token,
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    unrelated = subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-Command", "Start-Sleep -Seconds 30"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        assert watcher.poll() is None
        release_controlled_launcher(environment)
        watcher.wait(timeout=5)
        assert unrelated.poll() is None
    finally:
        if watcher.poll() is None:
            watcher.terminate()
            watcher.wait(timeout=5)
        unrelated.terminate()
        unrelated.wait(timeout=5)


def test_controlled_start_duplicate_stale_stop_and_restart(tmp_path: Path) -> None:
    repo, environment, browser = controlled_launcher(tmp_path)
    scripts = repo / "scripts"
    manifest = repo / ".second-brain-runtime" / "manifest.v1.json"
    unrelated = subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-Command", "Start-Sleep -Seconds 90"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        started = run_launcher(scripts / START.name, environment)
        assert started.returncode == 0, started.stderr
        assert browser.read_text(encoding="utf-8") == "ready"
        assert listener_open(8000) and listener_open(5173)
        original = manifest.read_bytes()
        state = json.loads(original)
        assert state["phase"] == "ready"
        assert {item["role"]: item["classification"] for item in state["services"]} == {
            "database": "healthy_reused",
            "api": "created_current",
            "frontend": "created_current",
        }
        owned_pids = {item["role"]: item["pid"] for item in state["processes"]}

        duplicate = run_launcher(scripts / START.name, environment, "-NoBrowser")
        assert duplicate.returncode == 0, duplicate.stderr
        repeated = json.loads(manifest.read_text(encoding="utf-8"))
        assert {
            item["role"]: item["pid"] for item in repeated["processes"]
        } == owned_pids
        assert all(
            item["classification"] == "previously_owned"
            for item in repeated["services"]
            if item["role"] != "database"
        )

        good = manifest.read_bytes()
        repeated["repository_fingerprint"] = "0" * 64
        manifest.write_text(json.dumps(repeated), encoding="utf-8")
        stale = run_launcher(scripts / STOP.name, environment)
        assert stale.returncode != 0
        assert listener_open(8000) and listener_open(5173)
        assert unrelated.poll() is None
        manifest.write_bytes(good)

        stopped = run_launcher(scripts / STOP.name, environment)
        assert stopped.returncode == 0, stopped.stderr
        for _ in range(20):
            if not listener_open(8000) and not listener_open(5173):
                break
            time.sleep(0.1)
        assert not listener_open(8000) and not listener_open(5173)
        assert not manifest.exists()
        assert not list((repo / ".second-brain-runtime").glob("*.status.log"))
        assert unrelated.poll() is None
        repeated_stop = run_launcher(scripts / STOP.name, environment)
        assert repeated_stop.returncode == 0, repeated_stop.stderr
    finally:
        release_controlled_launcher(environment)
        unrelated.terminate()
        unrelated.wait(timeout=5)


def test_controlled_partial_startup_rolls_back_only_owned_children(
    tmp_path: Path,
) -> None:
    repo, environment, browser = controlled_launcher(tmp_path, rollback_frontend=True)
    runtime = repo / ".second-brain-runtime"
    unrelated = subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-Command", "Start-Sleep -Seconds 90"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        result = run_launcher(repo / "scripts" / START.name, environment)
        assert result.returncode != 0
        assert not browser.exists()
        assert not listener_open(8000) and not listener_open(5173)
        assert not (runtime / "manifest.v1.json").exists()
        startup = json.loads((runtime / "startup.v1.json").read_text(encoding="utf-8"))
        assert startup["phase"] == "stopping"
        assert len(startup["shutdown"]["trees"]) == 2
        assert len(list(runtime.glob("*.status.log"))) == 2
        assert unrelated.poll() is None
    finally:
        release_controlled_launcher(environment)
        unrelated.terminate()
        unrelated.wait(timeout=5)


def test_controlled_healthy_unowned_responder_is_preserved(tmp_path: Path) -> None:
    repo, environment, browser = controlled_launcher(tmp_path)
    server = tmp_path / "controlled-http.py"
    python = Path(__file__).parents[1] / ".venv" / "Scripts" / "python.exe"
    unrelated = subprocess.Popen(
        [
            str(python),
            str(server),
            "8000",
            "api",
            environment["SECOND_BRAIN_TEST_CLEANUP_SENTINEL"],
            environment["SECOND_BRAIN_TEST_CLEANUP_TOKEN"],
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(50):
            if listener_open(8000):
                break
            time.sleep(0.1)
        assert listener_open(8000)
        result = run_launcher(repo / "scripts" / START.name, environment)
        assert result.returncode != 0
        assert unrelated.poll() is None
        assert listener_open(8000)
        assert not listener_open(5173)
        assert not browser.exists()
        runtime = repo / ".second-brain-runtime"
        assert not (runtime / "manifest.v1.json").exists()
        startup = json.loads((runtime / "startup.v1.json").read_text(encoding="utf-8"))
        assert any(
            item["role"] == "api" and item["classification"] == "unrelated_ambiguous"
            for item in startup["services"]
        )
    finally:
        release_controlled_launcher(environment)
        unrelated.terminate()
        unrelated.wait(timeout=5)


def isolated_shortcut_installer(tmp_path: Path) -> tuple[Path, Path, Path]:
    """Copy the real installer, substituting only its Desktop location lookup."""

    repo = fake_repo(tmp_path / "repo with spaces")
    scripts = repo / "scripts"
    shutil.copy2(MODULE, scripts / MODULE.name)
    for name in ("start-second-brain.ps1", "stop-second-brain.ps1"):
        (scripts / name).write_text("# controlled fixture\n", encoding="utf-8")
    source = SHORTCUTS.read_text(encoding="utf-8")
    lookup = (
        "$desktop = [Environment]::GetFolderPath("
        "[Environment+SpecialFolder]::DesktopDirectory)"
    )
    assert source.count(lookup) == 1
    destination = tmp_path / "isolated Desktop"
    destination.mkdir()
    source = source.replace(lookup, f"$desktop = {ps_literal(destination)}")
    installer = scripts / SHORTCUTS.name
    installer.write_text(source, encoding="utf-8")
    return repo, destination, installer


def shortcut_details(path: Path) -> dict[str, str]:
    command = (
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut("
        + ps_literal(path)
        + ");[pscustomobject]@{target=$s.TargetPath;arguments=$s.Arguments;"
        "working_directory=$s.WorkingDirectory}|ConvertTo-Json -Compress"
    )
    result = run_powershell(["-Command", command])
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def test_isolated_shortcut_create_replace_and_whatif(tmp_path: Path) -> None:
    repo, desktop, installer = isolated_shortcut_installer(tmp_path)
    preview = run_powershell(["-File", str(installer), "-WhatIf"])
    assert preview.returncode == 0, preview.stderr
    assert not list(desktop.iterdir())

    for _ in range(2):
        installed = run_powershell(["-File", str(installer)])
        assert installed.returncode == 0, installed.stderr
        assert {path.name for path in desktop.iterdir()} == {
            "Second Brain - Start.lnk",
            "Second Brain - Stop.lnk",
        }
        for role in ("Start", "Stop"):
            link = desktop / f"Second Brain - {role}.lnk"
            details = shortcut_details(link)
            assert details["target"].lower().endswith("\\powershell.exe")
            assert details["arguments"] == (
                '-NoLogo -NoProfile -File "'
                + str(repo / "scripts" / f"{role.lower()}-second-brain.ps1")
                + '"'
            )
            assert details["working_directory"] == str(repo)
    assert not any(path.name.startswith(".second-brain-") for path in desktop.iterdir())


def test_isolated_shortcut_refuses_unrelated_file_before_any_write(
    tmp_path: Path,
) -> None:
    _, desktop, installer = isolated_shortcut_installer(tmp_path)
    unrelated = desktop / "Second Brain - Start.lnk"
    unrelated.write_bytes(b"unrelated shortcut content")
    before = unrelated.read_bytes()
    result = run_powershell(["-File", str(installer)])
    assert result.returncode != 0
    assert unrelated.read_bytes() == before
    assert {path.name for path in desktop.iterdir()} == {unrelated.name}
