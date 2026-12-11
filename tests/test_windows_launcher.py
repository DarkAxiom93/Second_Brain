# ruff: noqa: E501
"""Focused CP127 Windows launcher ownership and publication checks."""

from __future__ import annotations

import json
import os
import socket
import subprocess
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from tests.powershell import run_powershell

ROOT = Path(__file__).parents[1]
MODULE = ROOT / "scripts" / "Launcher.Common.psm1"
START = ROOT / "scripts" / "start-second-brain.ps1"
STOP = ROOT / "scripts" / "stop-second-brain.ps1"
SHORTCUTS = ROOT / "scripts" / "install-desktop-shortcuts.ps1"


def ps_literal(value: Path | str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def fake_repo(tmp_path: Path) -> Path:
    repo = tmp_path / "fixture-repo"
    for directory in ("scripts", "app", "frontend", ".venv"):
        (repo / directory).mkdir(parents=True, exist_ok=True)
    for file in ("pyproject.toml", "compose.yaml"):
        (repo / file).write_text("fixture", encoding="utf-8")
    for script in ("start-api.ps1", "frontend-dev.ps1"):
        (repo / "scripts" / script).write_text(
            "param([string]$LauncherNonce,[string]$LauncherFingerprint) "
            "Start-Sleep -Seconds 30",
            encoding="utf-8",
        )
    return repo


def invoke(command: str) -> subprocess.CompletedProcess[str]:
    return run_powershell(["-Command", command])


@contextmanager
def http_fixture(
    tmp_path: Path,
    *,
    port: int,
    routes: dict[str, tuple[int, str, str, str | None]],
    host: str = "127.0.0.1",
) -> Iterator[subprocess.Popen[str]]:
    tmp_path.mkdir(parents=True, exist_ok=True)
    script = tmp_path / f"http-{port}.py"
    script.write_text(
        """import http.server, json, sys
host=sys.argv[1]; port=int(sys.argv[2]); routes=json.loads(sys.argv[3])
class H(http.server.BaseHTTPRequestHandler):
  def do_GET(self):
    status,ctype,body,location=routes.get(self.path,[404,'text/plain','missing',None])
    self.send_response(status)
    self.send_header('Content-Type',ctype)
    if location: self.send_header('Location',location)
    self.end_headers(); self.wfile.write(body.encode())
  def log_message(self,*args): pass
http.server.ThreadingHTTPServer((host,port),H).serve_forever()
""",
        encoding="utf-8",
    )
    process = subprocess.Popen(
        [
            str(ROOT / ".venv" / "Scripts" / "python.exe"),
            str(script),
            host,
            str(port),
            json.dumps(routes),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        text=True,
    )
    try:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                    break
            except OSError:
                time.sleep(0.05)
        else:
            raise AssertionError("controlled HTTP fixture did not listen")
        yield process
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


def docker_inspect(repo: Path, *, running: bool, valid_binding: bool = True) -> dict:
    binding = {"HostIp": "127.0.0.1", "HostPort": "5433"}
    if not valid_binding:
        binding = {"HostIp": "0.0.0.0", "HostPort": "5433"}
    return {
        "Id": "a" * 64,
        "Config": {
            "Image": "pgvector/pgvector:0.8.5-pg16-bookworm",
            "Labels": {
                "com.docker.compose.project": "second-brain",
                "com.docker.compose.service": "db",
                "com.docker.compose.project.working_dir": str(repo),
            },
        },
        "HostConfig": {"PortBindings": {"5432/tcp": [binding]}},
        "Mounts": [
            {
                "Type": "volume",
                "Name": "second-brain_postgres_data",
                "Destination": "/var/lib/postgresql/data",
            }
        ],
        "NetworkSettings": {"Ports": {"5432/tcp": [binding] if running else None}},
        "State": {
            "Running": running,
            "Health": {"Status": "healthy" if running else ""},
            "StartedAt": "2026-01-01T00:00:00Z",
            "FinishedAt": "2026-01-02T00:00:00Z",
        },
        "RestartCount": 0,
    }


def fake_docker_env(
    tmp_path: Path, *, ids: list[str], inspect: dict | None
) -> dict[str, str]:
    binary = tmp_path / "bin"
    binary.mkdir(parents=True)
    ids_file = tmp_path / "ids.txt"
    ids_file.write_text("\n".join(ids), encoding="utf-8")
    inspect_file = tmp_path / "inspect.json"
    inspect_file.write_text(
        json.dumps([inspect] if inspect is not None else []), encoding="utf-8"
    )
    (binary / "docker.cmd").write_text(
        "@echo off\r\n"
        'if /I "%1"=="compose" (type "%FAKE_DOCKER_IDS%" & exit /b 0)\r\n'
        'if /I "%1"=="inspect" (type "%FAKE_DOCKER_INSPECT%" & exit /b 0)\r\n'
        "exit /b 1\r\n",
        encoding="utf-8",
    )
    env = os.environ.copy()
    env["PATH"] = str(binary) + os.pathsep + env["PATH"]
    env["FAKE_DOCKER_IDS"] = str(ids_file)
    env["FAKE_DOCKER_INSPECT"] = str(inspect_file)
    return env


def test_cp127_scripts_parse_in_windows_powershell_51() -> None:
    files = [
        MODULE,
        START,
        STOP,
        SHORTCUTS,
        ROOT / "scripts/start-api.ps1",
        ROOT / "scripts/frontend-dev.ps1",
    ]
    command = (
        "$bad=0;"
        + ";".join(
            f"$e=$null;[Management.Automation.Language.Parser]::ParseFile({ps_literal(path)},[ref]$null,[ref]$e)|Out-Null;if($e){{$bad=1}}"
            for path in files
        )
        + ";exit $bad"
    )
    assert invoke(command).returncode == 0


def test_atomic_publication_is_exclusive_validated_and_recoverable(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$v=New-LaunchState $c '0123456789abcdef0123456789abcdef';"
        "Write-LauncherJsonAtomic $c $c.Startup $v;$r=Read-LauncherJson $c $c.Startup;"
        "if($r.version-ne 1 -or (Get-ChildItem $c.Runtime -Filter '.publish-*').Count-ne 0){exit 4}"
    )
    assert invoke(command).returncode == 0


def test_atomic_publication_rejects_incomplete_replacement_and_preserves_state(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$good=New-LaunchState $c '0123456789abcdef0123456789abcdef';"
        "Write-LauncherJsonAtomic $c $c.Startup $good;"
        "$before=[IO.File]::ReadAllText($c.Startup);"
        "$bad=[ordered]@{version=1};"
        "try{Write-LauncherJsonAtomic $c $c.Startup $bad;exit 20}"
        "catch{if([IO.File]::ReadAllText($c.Startup)-cne $before){exit 21};"
        "if((Get-ChildItem $c.Runtime -Filter '.publish-*').Count-ne 0){exit 22}}"
    )
    assert invoke(command).returncode == 0


def test_repository_identity_rejects_missing_markers(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    (repo / "compose.yaml").unlink()
    command = f"Import-Module {ps_literal(MODULE)} -Force;try{{Get-LauncherContext {ps_literal(repo / 'scripts')};exit 3}}catch{{exit 0}}"
    assert invoke(command).returncode == 0


def test_lock_contention_refuses_second_owner(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$a=Enter-LauncherLock $c;try{try{$b=Enter-LauncherLock $c;exit 5}catch{exit 0}}finally{$a.Dispose()}"
    )
    assert invoke(command).returncode == 0


def test_malformed_state_preserves_file_and_grants_no_authority(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    runtime = repo / ".second-brain-runtime"
    runtime.mkdir()
    state = runtime / "manifest.v1.json"
    state.write_text("{malformed", encoding="utf-8")
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "try{Read-LauncherJson $c $c.Manifest;exit 5}catch{if(Test-Path $c.Manifest){exit 0}else{exit 6}}"
    )
    assert invoke(command).returncode == 0


def test_substituted_repository_fingerprint_fails_closed(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$v=[pscustomobject]@{version=1;repository=$c.Repository;repository_fingerprint='substituted';nonce='0123456789abcdef0123456789abcdef';generation=1};"
        "if(Test-StateHeader $c $v){exit 7}else{exit 0}"
    )
    assert invoke(command).returncode == 0


def test_owned_process_requires_pid_creation_executable_nonce_and_script(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    sleeper = repo / "scripts" / "start-api.ps1"
    nonce = "abcdef0123456789abcdef0123456789"
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$s={ps_literal(sleeper)};$n='{nonce}';$f=('a'*64);"
        f"$c=[pscustomobject]@{{Fingerprint=$f;Repository={ps_literal(repo)}}};"
        "$p=Start-Process powershell.exe -ArgumentList @('-NoProfile','-File',('"
        + '"'
        + "'+$s+'"
        + '"'
        + "'),'-LauncherNonce',$n,'-LauncherFingerprint',$f) -PassThru -WindowStyle Hidden;"
        "try{Start-Sleep -Milliseconds 500;$e=Get-ProcessEvidence $p.Id 'api' $n $f $s 8000 2;if(-not(Test-ProcessEvidence $c $e)){exit 8};$e.creation_utc='2000-01-01T00:00:00.0000000Z';if(Test-ProcessEvidence $c $e){exit 9}}finally{Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue}"
    )
    assert invoke(command).returncode == 0


def test_pid_substitution_never_stops_unrelated_fixture(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    sleeper = tmp_path / "unrelated.ps1"
    sleeper.write_text("Start-Sleep -Seconds 30", encoding="utf-8")
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;$s={ps_literal(sleeper)};"
        "$p=Start-Process powershell.exe -ArgumentList @('-NoProfile','-File',('"
        + '"'
        + "'+$s+'"
        + '"'
        + "')) -PassThru -WindowStyle Hidden;"
        f"$c=[pscustomobject]@{{Fingerprint=('a'*64);Repository={ps_literal(repo)}}};"
        "try{$e=[pscustomobject]@{role='api';pid=$p.Id;parent_pid=0;creation_utc='2000-01-01T00:00:00Z';executable=$p.Path;nonce='0123456789abcdef0123456789abcdef';repository_fingerprint=('a'*64);script=$s;port=8000;generation=2};try{Stop-VerifiedProcessTree $c $e 0}catch{};if($p.HasExited){exit 9}}finally{Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue}"
    )
    assert invoke(command).returncode == 0


def test_current_launch_fallback_terminates_only_exact_direct_child(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    sleeper = repo / "scripts" / "start-api.ps1"
    nonce = "abcdef0123456789abcdef0123456789"
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$s={ps_literal(sleeper)};$n='{nonce}';$f=('a'*64);"
        f"$c=[pscustomobject]@{{Fingerprint=$f;Repository={ps_literal(repo)}}};"
        "$argsLine='-NoProfile -File \"'+$s+'\" -LauncherNonce '+$n+"
        "' -LauncherFingerprint '+$f;"
        "$owned=Start-Process powershell.exe -ArgumentList $argsLine "
        "-PassThru -WindowStyle Hidden;"
        "$other=Start-Process powershell.exe -ArgumentList "
        "'-NoProfile -Command Start-Sleep -Seconds 30' -PassThru -WindowStyle Hidden;"
        "try{Start-Sleep -Milliseconds 500;"
        "$e=Get-ProcessEvidence $owned.Id 'api' $n $f $s 8000 2;"
        "Stop-VerifiedProcessTree $c $e 1 -CurrentLaunch;"
        "$owned.Refresh();$other.Refresh();"
        "if(-not $owned.HasExited -or $other.HasExited){exit 23}"
        "}finally{Stop-Process -Id $owned.Id -Force -ErrorAction SilentlyContinue;"
        "Stop-Process -Id $other.Id -Force -ErrorAction SilentlyContinue}"
    )
    assert invoke(command).returncode == 0


def test_generation_fenced_pending_creation_recovers_exact_nonce_process(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    sleeper = repo / "scripts" / "start-api.ps1"
    nonce = "0123456789abcdef0123456789abcdef"
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        f"$s={ps_literal(sleeper)};$n='{nonce}';$state=New-LaunchState $c $n;"
        "$state.generation=2;$state.phase='creating';"
        "$state.pending=[ordered]@{role='api';script=$s;port=8000;generation=2;status='launching'};"
        "Write-LauncherJsonAtomic $c $c.Startup $state;"
        "$argsLine='-NoProfile -File \"'+$s+'\" -LauncherNonce '+$n+"
        "' -LauncherFingerprint '+$c.Fingerprint;"
        "$p=Start-Process powershell.exe -ArgumentList $argsLine "
        "-PassThru -WindowStyle Hidden;"
        "try{Start-Sleep -Milliseconds 500;"
        "if(-not(Resolve-PendingProcess $c $state)){exit 10};"
        "if($null-ne $state.pending -or $state.generation-ne 3 -or "
        "$state.processes.Count-ne 1 -or $state.services.Count-ne 1){exit 11};"
        "$saved=Read-LauncherJson $c $c.Startup;"
        "if($saved.generation-ne 3 -or $saved.processes.Count-ne 1){exit 12}"
        "}finally{Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue}"
    )
    assert invoke(command).returncode == 0


def test_start_encodes_all_four_service_classifications() -> None:
    text = START.read_text(encoding="utf-8")
    assert "created_current" in text
    assert "healthy_reused" in text
    assert "previous launcher ownership" in text
    assert "unrelated or unhealthy" in text


def test_interrupted_startup_promotes_only_complete_verified_state() -> None:
    text = START.read_text(encoding="utf-8")
    recovery = text[
        text.index("if (Test-Path -LiteralPath $context.Startup)") : text.index(
            "$nonce=[Guid]"
        )
    ]
    assert "Test-LauncherStateValue" in recovery
    assert "Test-ProcessEvidence" in recovery
    assert "127.0.0.1:8000/ready" in recovery
    assert "127.0.0.1:5173/api/ready" in recovery
    assert "incomplete or ambiguous" in recovery


def test_browser_open_is_gated_after_direct_and_proxied_readiness() -> None:
    text = START.read_text(encoding="utf-8")
    ready = text.rindex("$state.phase='ready'")
    browser = text.rindex("Open-LauncherBrowser")
    assert ready < browser
    assert text.index("127.0.0.1:8000/ready") < browser
    assert text.index("127.0.0.1:5173/api/ready") < browser


def test_partial_failure_rollback_is_exact_owned_and_database_fenced() -> None:
    text = START.read_text(encoding="utf-8")
    rollback = text[text.index("} catch {", text.index("$state.phase='ready'")) :]
    assert "Get-VerifiedProcessTreeEvidence" in rollback
    assert "Stop-JournaledProcessTree" in rollback
    assert "$databaseStarted" in rollback
    assert "Test-DatabaseLifecycleOwnership" in rollback
    assert "docker compose --env-file .env.example down" not in rollback


def test_database_start_intent_is_published_before_docker_start() -> None:
    text = START.read_text(encoding="utf-8")
    stopped_branch = text[text.index("if (-not $dbBefore.running)") :]
    intent = stopped_branch.index("start_intent=$true")
    publication = stopped_branch.index(
        "Write-LauncherJsonAtomic $context $context.Startup $state", intent
    )
    docker_start = stopped_branch.index("& docker start $dbBefore.id", publication)
    assert intent < publication < docker_start
    assert "pre_running=$false" in stopped_branch[intent:docker_start]
    assert "Interrupted database start lifecycle is ambiguous" in text
    empty_recovery = text[text.index("if($interrupted.phase -eq 'starting'") :]
    assert "$null -eq $interrupted.database" in empty_recovery.split("{", 1)[0]


def test_database_start_intent_round_trips_as_typed_generation_fence(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$s=New-LaunchState $c '0123456789abcdef0123456789abcdef';"
        "$s.generation=2;$s.phase='database_start_pending';"
        "$s.database=[ordered]@{id='exact-container';owned_start=$false;"
        "start_intent=$true;pre_running=$false;generation=2;"
        "pre_started_utc='2026-01-01T00:00:00Z';"
        "pre_finished_utc='2026-01-02T00:00:00Z';pre_restart_count=0;"
        "intent_utc='2026-01-03T00:00:00Z';start_call_utc=$null;post_started_utc=$null;"
        "post_restart_count=$null};"
        "Write-LauncherJsonAtomic $c $c.Startup $s;"
        "$r=Read-LauncherJson $c $c.Startup;"
        "if(-not(Test-LauncherStateValue $c $r)){exit 35};"
        "if($r.generation-ne 2 -or $r.database.id-cne 'exact-container' -or "
        "-not $r.database.start_intent -or $r.database.owned_start -or "
        "$r.database.pre_running -or $r.services.Count-ne 0){exit 36}"
    )
    assert invoke(command).returncode == 0


def test_stop_is_repeated_safe_and_never_stops_reused_or_docker_desktop() -> None:
    text = STOP.read_text(encoding="utf-8")
    assert "Nothing was stopped" in text
    assert "Test-ManifestStopAuthority" in text
    assert "owned_start" in text
    assert "Reused services and Docker Desktop were left running" in text
    assert "docker compose --env-file .env.example stop db" in text
    assert "down -v" not in text


def test_stop_requests_grace_before_forced_exact_identity_fallback() -> None:
    text = MODULE.read_text(encoding="utf-8")
    stop = text[text.index("function Stop-VerifiedProcessTree") :]
    assert stop.index("CloseMainWindow") < stop.index("Start-Sleep")
    assert stop.index("Start-Sleep") < stop.index(".Kill()")
    assert "creation_utc" in stop
    assert "Test-ProcessEvidence $Context $Evidence" in stop


def test_partial_shutdown_manifest_allows_only_absent_roots_and_closed_ports(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    nonce = "0123456789abcdef0123456789abcdef"
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        f"$s=New-LaunchState $c '{nonce}';$s.generation=10;$s.phase='stopping';"
        "$s.database=[ordered]@{id='fixture-db';owned_start=$false;"
        "start_intent=$false;pre_running=$true;generation=2;"
        "pre_started_utc='2026-01-01T00:00:00Z';"
        "pre_finished_utc='2026-01-02T00:00:00Z';pre_restart_count=0;"
        "intent_utc=$null;start_call_utc=$null;post_started_utc='2026-01-01T00:00:00Z';"
        "post_restart_count=0};"
        "$s.services=@([pscustomobject]@{role='database';classification='healthy_reused'},"
        "[pscustomobject]@{role='api';classification='previously_owned'},"
        "[pscustomobject]@{role='frontend';classification='previously_owned'});"
        "$exe=(Get-Command powershell.exe).Source;"
        "$api=[pscustomobject]@{role='api';pid=2147483001;parent_pid=1;"
        "creation_utc='2000-01-01T00:00:00.0000000Z';executable=$exe;"
        f"nonce='{nonce}';repository_fingerprint=$c.Fingerprint;"
        "script=($c.Repository+'\\scripts\\start-api.ps1');port=8000;generation=4};"
        "$front=[pscustomobject]@{role='frontend';pid=2147483002;parent_pid=1;"
        "creation_utc='2000-01-01T00:00:00.0000000Z';executable=$exe;"
        f"nonce='{nonce}';repository_fingerprint=$c.Fingerprint;"
        "script=($c.Repository+'\\scripts\\frontend-dev.ps1');port=5173;generation=7};"
        "$s.processes=@($api,$front);"
        "$s.logs=@(($c.Runtime+'\\'+$s.nonce+'-api.status.log'),"
        "($c.Runtime+'\\'+$s.nonce+'-frontend.status.log'));"
        "$s.shutdown=[ordered]@{generation=10;trees=@("
        "[pscustomobject]@{role='api';root_pid=$api.pid;port=8000;nodes=@("
        "[pscustomobject]@{pid=$api.pid;parent_pid=1;creation_utc=$api.creation_utc;executable=$exe})},"
        "[pscustomobject]@{role='frontend';root_pid=$front.pid;port=5173;nodes=@("
        "[pscustomobject]@{pid=$front.pid;parent_pid=1;creation_utc=$front.creation_utc;executable=$exe})})};"
        "if(-not(Test-ManifestStopAuthority $c $s)){exit 33};"
        "if(Test-ManifestOwnership $c $s){exit 34}"
    )
    assert invoke(command).returncode == 0


def test_stale_parent_edge_and_orphaned_descendant_refuse_tree_completion() -> None:
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$root=[pscustomobject]@{pid=100;parent_pid=1;creation_utc='2026-01-02T00:00:00Z';executable='powershell.exe'};"
        "$stale=[pscustomobject]@{pid=101;parent_pid=100;creation_utc='2026-01-01T00:00:00Z';executable='python.exe'};"
        "$tree=[pscustomobject]@{role='api';root_pid=100;port=8000;nodes=@($root,$stale)};"
        "if(Test-ProcessTreeEvidenceValue $tree){exit 70};"
        "$stale.creation_utc='2026-01-03T00:00:00Z';$stale.parent_pid=999;"
        "if(Test-ProcessTreeEvidenceValue $tree){exit 71}"
    )
    assert invoke(command).returncode == 0


def test_browser_failure_returns_safe_outcome_without_terminating_services() -> None:
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "function global:Start-Process { throw 'controlled browser failure' };"
        "if(Open-LauncherBrowser){exit 72}"
    )
    assert invoke(command).returncode == 0


def test_orphaned_exact_descendant_is_stopped_and_unrelated_process_survives(
    tmp_path: Path,
) -> None:
    root = tmp_path / "root.ps1"
    marker = tmp_path / "child.pid"
    child = tmp_path / "child.ps1"
    child.write_text("Start-Sleep -Seconds 40", encoding="utf-8")
    root.write_text(
        f"$p=Start-Process powershell.exe -ArgumentList @('-NoProfile','-File',"
        f"{ps_literal(str(child))}) -WindowStyle Hidden -PassThru;"
        f"[IO.File]::WriteAllText({ps_literal(str(marker))},[string]$p.Id);"
        "Start-Sleep -Seconds 2",
        encoding="utf-8",
    )
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$r=Start-Process powershell.exe -ArgumentList @('-NoProfile','-File',{ps_literal(str(root))}) -WindowStyle Hidden -PassThru;"
        "$u=Start-Process powershell.exe -ArgumentList @('-NoProfile','-Command','Start-Sleep -Seconds 40') -WindowStyle Hidden -PassThru;"
        "try{"
        f"$path={ps_literal(str(marker))};"
        "for($i=0;$i -lt 40 -and -not(Test-Path $path);$i++){Start-Sleep -Milliseconds 100};"
        "if(-not(Test-Path $path)){exit 80};$childId=[int][IO.File]::ReadAllText($path);"
        "$cp=Get-CimInstance Win32_Process -Filter ('ProcessId='+$childId);"
        "if($cp.ParentProcessId -ne $r.Id){exit 81};"
        "$created=(Get-Process -Id $childId).StartTime.ToUniversalTime().ToString('o');"
        "$rootCreated=$r.StartTime.ToUniversalTime().ToString('o');"
        "$tree=[pscustomobject]@{role='api';root_pid=$r.Id;port=8000;nodes=@("
        "[pscustomobject]@{pid=$r.Id;parent_pid=$PID;creation_utc=$rootCreated;executable=$r.Path},"
        "[pscustomobject]@{pid=$childId;parent_pid=$r.Id;creation_utc=$created;executable=$cp.ExecutablePath})};"
        "if(-not(Test-ProcessTreeEvidenceValue $tree)){exit 82};"
        "$r.WaitForExit(10000)|Out-Null;if(-not $r.HasExited -or -not(Get-Process -Id $childId -ErrorAction SilentlyContinue)){exit 83};"
        "$e=[pscustomobject]@{role='api';pid=$r.Id;port=8000};"
        "$original=$tree.nodes[1].creation_utc;$tree.nodes[1].creation_utc='2000-01-01T00:00:00Z';"
        "try{Stop-JournaledProcessTree $null $e $tree 0;exit 86}catch{};"
        "if(-not(Get-Process -Id $childId -ErrorAction SilentlyContinue)){exit 87};"
        "$tree.nodes[1].creation_utc=$original;"
        "Stop-JournaledProcessTree $null $e $tree 0;"
        "if(Get-Process -Id $childId -ErrorAction SilentlyContinue){exit 84};"
        "$u.Refresh();if($u.HasExited){exit 85}"
        "}finally{Stop-Process -Id $r.Id -Force -ErrorAction SilentlyContinue;"
        "if($childId){Stop-Process -Id $childId -Force -ErrorAction SilentlyContinue};"
        "Stop-Process -Id $u.Id -Force -ErrorAction SilentlyContinue}"
    )
    result = invoke(command)
    assert result.returncode == 0, (result.stdout, result.stderr)


def test_descendant_enumeration_ignores_older_stale_parent_edge_and_keeps_valid_ancestry() -> (
    None
):
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$relationships=@("
        "[pscustomobject]@{ProcessId=20;ParentProcessId=10},"
        "[pscustomobject]@{ProcessId=30;ParentProcessId=20},"
        "[pscustomobject]@{ProcessId=40;ParentProcessId=10},"
        "[pscustomobject]@{ProcessId=50;ParentProcessId=40});"
        "$identities=@{"
        "20=[pscustomobject]@{pid=20;parent_pid=10;creation_utc='2026-01-01T00:00:01Z';executable='valid-child.exe'};"
        "30=[pscustomobject]@{pid=30;parent_pid=20;creation_utc='2026-01-01T00:00:02Z';executable='valid-grandchild.exe'};"
        "40=[pscustomobject]@{pid=40;parent_pid=10;creation_utc='2025-12-31T23:59:59Z';executable='stale-reused.exe'};"
        "50=[pscustomobject]@{pid=50;parent_pid=40;creation_utc='2026-01-01T00:00:03Z';executable='not-traversed.exe'}};"
        "$resolver={param($id)$identities[[int]$id]};"
        "$result=@(Get-DescendantProcessIds 10 '2026-01-01T00:00:00Z' $relationships $resolver);"
        "if($result.Count-ne 2 -or $result[0]-ne 20 -or $result[1]-ne 30){exit 90}"
    )
    assert invoke(command).returncode == 0


def test_descendant_enumeration_refuses_pid_reuse_identity_change() -> None:
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$relationships=@([pscustomobject]@{ProcessId=20;ParentProcessId=10});"
        "$resolver={param($id)[pscustomobject]@{pid=20;parent_pid=99;creation_utc='2026-01-01T00:00:01Z';executable='reused.exe'}};"
        "try{Get-DescendantProcessIds 10 '2026-01-01T00:00:00Z' $relationships $resolver;exit 91}"
        "catch{if($_.Exception.Message-notmatch 'identity is ambiguous'){exit 92};exit 0}"
    )
    assert invoke(command).returncode == 0


def test_descendant_enumeration_refuses_ambiguous_process_identity() -> None:
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$relationships=@([pscustomobject]@{ProcessId=20;ParentProcessId=10});"
        "$resolver={param($id)[pscustomobject]@{pid=20;parent_pid=10;creation_utc='not-a-time';executable=''}};"
        "try{Get-DescendantProcessIds 10 '2026-01-01T00:00:00Z' $relationships $resolver;exit 93}"
        "catch{if($_.Exception.Message-notmatch 'identity is ambiguous'){exit 94};exit 0}"
    )
    assert invoke(command).returncode == 0


def test_database_identity_is_parsed_live_and_loopback_only() -> None:
    text = MODULE.read_text(encoding="utf-8")
    assert 'parsed.host == "127.0.0.1"' in text
    assert "parsed.port == 5433" in text
    assert 'parsed.database == "second_brain"' in text
    assert "SELECT current_database()" in text


def test_stopped_database_container_is_discovered_with_configured_binding(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    container = docker_inspect(repo, running=False)
    env = fake_docker_env(tmp_path, ids=["a" * 64], inspect=container)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "$d=Get-DatabaseContainerIdentity $c;"
        "if($null-eq $d -or $d.running -or $d.id-cne ('a'*64) -or "
        "$d.configured_binding-cne '127.0.0.1:5433:5432' -or "
        "$null-ne $d.published_binding){exit 40}"
    )
    assert run_powershell(["-Command", command], env=env).returncode == 0


def test_database_container_discovery_refuses_absent_and_multiple(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    absent_env = fake_docker_env(tmp_path / "absent", ids=[], inspect=None)
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        "if($null-ne (Get-DatabaseContainerIdentity $c)){exit 41}"
    )
    assert run_powershell(["-Command", command], env=absent_env).returncode == 0

    multiple_env = fake_docker_env(
        tmp_path / "multiple",
        ids=["a" * 64, "b" * 64],
        inspect=docker_inspect(repo, running=False),
    )
    refusal = command.replace(
        "if($null-ne (Get-DatabaseContainerIdentity $c)){exit 41}",
        "try{Get-DatabaseContainerIdentity $c;exit 42}catch{exit 0}",
    )
    assert run_powershell(["-Command", refusal], env=multiple_env).returncode == 0


def test_database_container_discovery_refuses_invalid_configured_or_published_binding(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    for index, running in enumerate((False, True)):
        case = tmp_path / f"invalid-{index}"
        env = fake_docker_env(
            case,
            ids=["a" * 64],
            inspect=docker_inspect(repo, running=running, valid_binding=False),
        )
        command = (
            f"Import-Module {ps_literal(MODULE)} -Force;"
            f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
            "try{Get-DatabaseContainerIdentity $c;exit 43}catch{exit 0}"
        )
        assert run_powershell(["-Command", command], env=env).returncode == 0


def test_database_lifecycle_transition_rejects_external_start_and_restart() -> None:
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$d=[pscustomobject]@{id='db';pre_started_utc='2026-01-01T00:00:00Z';"
        "pre_finished_utc='2026-01-02T00:00:00Z';pre_restart_count=0;"
        "intent_utc='2026-01-03T00:00:00Z';start_call_utc='2026-01-03T00:00:00Z'};"
        "$stopped=[pscustomobject]@{id='db';running=$false;"
        "started_utc='2026-01-01T00:00:00Z';finished_utc='2026-01-02T00:00:00Z';restart_count=0};"
        "$external=[pscustomobject]@{id='db';running=$true;"
        "started_utc='2026-01-03T00:00:01Z';finished_utc='2026-01-02T00:00:00Z';restart_count=0};"
        "$restarted=[pscustomobject]@{id='db';running=$true;"
        "started_utc='2026-01-01T00:00:00Z';finished_utc='2026-01-02T00:00:00Z';restart_count=1};"
        "if(-not(Test-DatabasePreLifecycleMatch $d $stopped)){exit 44};"
        "if(Test-DatabasePreLifecycleMatch $d $external){exit 45};"
        "if(Test-DatabaseStartTransition $d $restarted){exit 46};"
        "if(-not(Test-DatabaseStartTransition $d $external)){exit 47}"
    )
    assert invoke(command).returncode == 0


def test_database_shutdown_authority_refuses_same_container_timestamp_evidence() -> (
    None
):
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;"
        "$d=[pscustomobject]@{id='same-container';owned_start=$true;"
        "start_intent=$false;post_started_utc='2026-01-03T00:00:01Z';post_restart_count=0};"
        "try{Test-DatabaseLifecycleOwnership $null $d;exit 88}"
        "catch{if($_.Exception.Message -notmatch 'no independently verifiable causation'){exit 89};exit 0}"
    )
    assert invoke(command).returncode == 0


def test_api_readiness_requires_exact_json_and_rejects_redirects(
    tmp_path: Path,
) -> None:
    cases = (
        ((200, "application/json", '{"status":"ready"}', None), True),
        ((200, "application/json", '{"status":"ready","extra":1}', None), False),
        ((200, "text/plain", '{"status":"ready"}', None), False),
        ((302, "text/plain", "", "http://127.0.0.1:8000/target"), False),
    )
    for index, (response, expected) in enumerate(cases):
        with http_fixture(
            tmp_path / str(index), port=8000, routes={"/ready": response}
        ):
            result = invoke(
                f"Import-Module {ps_literal(MODULE)} -Force;"
                f"if((Invoke-JsonReadinessProbe 'http://127.0.0.1:8000/ready') -ne ${str(expected).lower()}){{exit 48}}"
            )
            assert result.returncode == 0


def test_frontend_identity_requires_exact_html_and_proxied_json(
    tmp_path: Path,
) -> None:
    html = '<title>Second Brain</title><div id="root"></div><script type="module" src="/src/main.tsx"></script>'
    valid_routes = {
        "/": (200, "text/html", html, None),
        "/api/ready": (200, "application/json", '{"status":"ready"}', None),
    }
    with http_fixture(tmp_path / "valid", port=5173, routes=valid_routes):
        assert (
            invoke(
                f"Import-Module {ps_literal(MODULE)} -Force;if(-not(Invoke-FrontendIdentityProbe)){{exit 49}}"
            ).returncode
            == 0
        )
    invalid_routes = dict(valid_routes)
    invalid_routes["/"] = (200, "text/html", "<html>unrelated</html>", None)
    with http_fixture(tmp_path / "invalid", port=5173, routes=invalid_routes):
        assert (
            invoke(
                f"Import-Module {ps_literal(MODULE)} -Force;if(Invoke-FrontendIdentityProbe){{exit 50}}"
            ).returncode
            == 0
        )


def test_wildcard_listener_is_not_exclusive_loopback_identity(tmp_path: Path) -> None:
    response = (200, "application/json", '{"status":"ready"}', None)
    with http_fixture(tmp_path, port=8000, host="0.0.0.0", routes={"/ready": response}):
        result = invoke(
            f"Import-Module {ps_literal(MODULE)} -Force;"
            "if($null-ne (Get-ExclusiveLoopbackListener 8000)){exit 51}"
        )
        assert result.returncode == 0


def test_valid_unrelated_http_responder_is_not_reusable_service(
    tmp_path: Path,
) -> None:
    repo = fake_repo(tmp_path)
    response = (200, "application/json", '{"status":"ready"}', None)
    with http_fixture(tmp_path / "direct", port=8000, routes={"/ready": response}):
        command = (
            f"Import-Module {ps_literal(MODULE)} -Force;"
            f"$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
            "if(-not(Test-RoleProbe 'api')){exit 54};"
            "if(Test-ReusableServiceIdentity $c 'api'){exit 55}"
        )
        assert invoke(command).returncode == 0


def test_safe_status_logs_are_allowlisted_and_arbitrary_output_is_not_redirected() -> (
    None
):
    text = MODULE.read_text(encoding="utf-8")
    start_process = text[
        text.index("function Start-LauncherProcess") : text.index(
            "function Stop-VerifiedProcessTree"
        )
    ]
    assert ".status.log" in start_process
    assert "version=1 role=" in start_process
    assert "RedirectStandardOutput" not in start_process
    assert "RedirectStandardError" not in start_process


def test_log_retention_refuses_foreign_files(tmp_path: Path) -> None:
    repo = fake_repo(tmp_path)
    foreign = repo / ".second-brain-runtime" / "foreign.log"
    command = (
        f"Import-Module {ps_literal(MODULE)} -Force;$c=Get-LauncherContext {ps_literal(repo / 'scripts')};"
        f"[IO.File]::WriteAllText({ps_literal(foreign)},'foreign');"
        "$m=[pscustomobject]@{nonce='0123456789abcdef0123456789abcdef';logs=@($c.Runtime+'\\foreign.log')};"
        "try{Remove-OwnedClosedLogs $c $m;exit 7}catch{if(Test-Path ($c.Runtime+'\\foreign.log')){exit 0}else{exit 8}}"
    )
    assert invoke(command).returncode == 0


def test_shortcuts_use_known_folder_trusted_powershell_and_safe_arguments() -> None:
    text = SHORTCUTS.read_text(encoding="utf-8")
    assert "DesktopDirectory" in text
    assert "Get-Command powershell.exe" in text
    assert "-NoLogo -NoProfile -File" in text
    assert "ExecutionPolicy" not in text
    assert "WorkingDirectory=$context.Repository" in text
    assert "Refusing to replace unrelated shortcut" in text


def test_shortcut_whatif_does_not_write_desktop() -> None:
    result = run_powershell(["-File", str(SHORTCUTS), "-WhatIf"])
    assert result.returncode == 0
    assert "What if:" in result.stdout


def test_launcher_sources_contain_no_secret_or_content_logging() -> None:
    combined = "\n".join(
        path.read_text(encoding="utf-8") for path in (MODULE, START, STOP, SHORTCUTS)
    )
    forbidden = (
        "OPENAI_API_KEY",
        "POSTGRES_PASSWORD",
        "document content",
        "provider payload",
        "down -v",
        "ExecutionPolicy Bypass",
    )
    assert all(value not in combined for value in forbidden)
