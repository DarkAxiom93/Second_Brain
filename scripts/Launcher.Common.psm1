Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$script:Classifications = @('created_current', 'previously_owned', 'healthy_reused', 'unrelated_ambiguous')

function Get-CanonicalPath([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Reparse-point paths are not accepted.' }
    return $item.FullName.TrimEnd('\')
}

function Assert-NoReparseAncestors([string]$Path) {
    $cursor = Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    while ($null -ne $cursor) {
        if (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Repository ancestry contains a reparse point.' }
        $cursor = $cursor.Parent
    }
}

function Get-Sha256([string]$Value) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Value)))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Get-LauncherContext([string]$ScriptsRoot) {
    $repo = Get-CanonicalPath (Split-Path -Parent $ScriptsRoot)
    Assert-NoReparseAncestors $repo
    foreach ($marker in @('pyproject.toml', 'compose.yaml', 'app', 'frontend', '.venv')) {
        $candidate = Join-Path $repo $marker
        if (-not (Test-Path -LiteralPath $candidate)) { throw 'Repository validation failed: a required marker is missing.' }
        $null = Get-CanonicalPath $candidate
    }
    $runtime = Join-Path $repo '.second-brain-runtime'
    if (Test-Path -LiteralPath $runtime) { $null = Get-CanonicalPath $runtime }
    else { $null = New-Item -ItemType Directory -Path $runtime -ErrorAction Stop }
    return [pscustomobject]@{
        Version = 1; Repository = $repo; Runtime = $runtime
        Fingerprint = Get-Sha256 ($repo.ToLowerInvariant())
        Manifest = Join-Path $runtime 'manifest.v1.json'
        Startup = Join-Path $runtime 'startup.v1.json'
        Lock = Join-Path $runtime 'launcher.lock'
    }
}

function Enter-LauncherLock($Context) {
    try {$target=Assert-RuntimeTarget $Context $Context.Lock;return [IO.File]::Open($target, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch { throw 'Another Second Brain Start or Stop operation is active.' }
}

function Assert-RuntimeTarget($Context, [string]$Path) {
    $full = [IO.Path]::GetFullPath($Path)
    $prefix = $Context.Runtime.TrimEnd('\') + '\'
    if (-not $full.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe launcher state target.' }
    if (-not (Split-Path -Parent $full).Equals($Context.Runtime, [StringComparison]::OrdinalIgnoreCase)) { throw 'Launcher state must be a direct runtime child.' }
    if(Test-Path -LiteralPath $full){$item=Get-Item -LiteralPath $full -Force -ErrorAction Stop;if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'Launcher state reparse points are not accepted.'}}
    return $full
}

function Test-ObjectProperties($Value, [string[]]$Required) {
    if($null -eq $Value){return $false}
    if($Value -is [Collections.IDictionary]){foreach($name in $Required){if(-not $Value.Contains($name)){return $false}};return $true}
    $names=@($Value.PSObject.Properties.Name);foreach($name in $Required){if($names -cnotcontains $name){return $false}}
    return $true
}

function Test-ProcessTreeEvidenceValue($Tree) {
    if(-not(Test-ObjectProperties $Tree @('role','root_pid','port','nodes')) -or @('api','frontend') -cnotcontains [string]$Tree.role -or @($Tree.nodes).Count -lt 1){return $false}
    $byId=@{};foreach($node in @($Tree.nodes)){if(-not(Test-ObjectProperties $node @('pid','parent_pid','creation_utc','executable')) -or $byId.ContainsKey([int]$node.pid)){return $false};$created=[DateTime]::MinValue;if(-not[DateTime]::TryParse([string]$node.creation_utc,[ref]$created) -or [string]::IsNullOrWhiteSpace([string]$node.executable)){return $false};$byId[[int]$node.pid]=$node}
    if(-not $byId.ContainsKey([int]$Tree.root_pid)){return $false}
    foreach($node in @($Tree.nodes|Where-Object{$_.pid -ne $Tree.root_pid})){
        $seen=@{};$cursor=$node
        while($cursor.pid -ne $Tree.root_pid){if($seen.ContainsKey([int]$cursor.pid) -or -not $byId.ContainsKey([int]$cursor.parent_pid)){return $false};$seen[[int]$cursor.pid]=$true;$parent=$byId[[int]$cursor.parent_pid];if([DateTime]::Parse($cursor.creation_utc) -lt [DateTime]::Parse($parent.creation_utc)){return $false};$cursor=$parent}
    }
    return $true
}

function Test-LauncherStateValue($Context,$Value) {
    if(-not(Test-ObjectProperties $Value @('version','repository','repository_fingerprint','nonce','generation','phase','created_utc','launcher_pid','database','services','processes','logs','pending','shutdown'))){return $false}
    if(-not(Test-StateHeader $Context $Value) -or $Value.version -isnot [int] -or $Value.generation -isnot [int] -or $Value.launcher_pid -isnot [int]){return $false}
    $created=[DateTime]::MinValue
    if(-not[DateTime]::TryParse([string]$Value.created_utc,[ref]$created) -or $Value.launcher_pid -le 0){return $false}
    if(@('starting','database_start_pending','creating','created','ready','stopping') -cnotcontains [string]$Value.phase){return $false}
    $roles=@()
    foreach($service in @($Value.services)){
        if(-not(Test-ObjectProperties $service @('role','classification')) -or @('database','api','frontend') -cnotcontains [string]$service.role -or $script:Classifications -cnotcontains [string]$service.classification -or $roles -ccontains [string]$service.role){return $false}
        $roles+=@([string]$service.role)
    }
    foreach($process in @($Value.processes)){
        if(-not(Test-ObjectProperties $process @('role','pid','parent_pid','creation_utc','executable','nonce','repository_fingerprint','script','port','generation'))){return $false}
        if($process.pid -isnot [int] -or $process.parent_pid -isnot [int] -or $process.port -isnot [int] -or $process.generation -isnot [int] -or @('api','frontend') -cnotcontains [string]$process.role -or $process.nonce -cne $Value.nonce -or $process.repository_fingerprint -cne $Context.Fingerprint -or $process.generation -le 0 -or $process.generation -gt $Value.generation){return $false}
    }
    foreach($log in @($Value.logs)){
        try{$target=Assert-RuntimeTarget $Context ([string]$log)}catch{return $false}
        if([IO.Path]::GetFileName($target) -cnotmatch ('^'+[regex]::Escape($Value.nonce)+'-(api|frontend)\.status\.log$')){return $false}
    }
    if($null -ne $Value.pending){
        if(-not(Test-ObjectProperties $Value.pending @('role','script','port','generation','status')) -or @('api','frontend') -cnotcontains [string]$Value.pending.role -or @('prepared','launching') -cnotcontains [string]$Value.pending.status -or $Value.pending.generation -ne $Value.generation){return $false}
    }
    if($null -ne $Value.database){
        if(-not(Test-ObjectProperties $Value.database @('id','owned_start','start_intent','pre_running','generation','pre_started_utc','pre_finished_utc','pre_restart_count','intent_utc','start_call_utc','post_started_utc','post_restart_count')) -or $Value.database.owned_start -isnot [bool] -or $Value.database.start_intent -isnot [bool] -or $Value.database.pre_running -isnot [bool] -or $Value.database.generation -isnot [int] -or $Value.database.pre_restart_count -isnot [int] -or ($null -ne $Value.database.post_restart_count -and $Value.database.post_restart_count -isnot [int]) -or [string]::IsNullOrWhiteSpace([string]$Value.database.id) -or $Value.database.generation -le 0 -or $Value.database.generation -gt $Value.generation){return $false}
    }
    if($Value.phase -eq 'ready'){
        if($null -ne $Value.pending -or @($Value.services).Count -ne 3){return $false}
        foreach($role in @('database','api','frontend')){if(@($Value.services|Where-Object{$_.role -eq $role}).Count -ne 1){return $false}}
    }
    if($Value.phase -eq 'stopping'){
        if($null -eq $Value.shutdown -or -not(Test-ObjectProperties $Value.shutdown @('generation','trees')) -or $Value.shutdown.generation -ne $Value.generation){return $false}
        foreach($tree in @($Value.shutdown.trees)){if(-not(Test-ProcessTreeEvidenceValue $tree)){return $false}}
    }
    return $true
}

function Write-LauncherJsonAtomic($Context, [string]$Path, $Value) {
    if(-not(Test-LauncherStateValue $Context $Value)){throw 'Launcher state is incomplete or invalid; publication was refused.'}
    $target = Assert-RuntimeTarget $Context $Path
    $temp = Assert-RuntimeTarget $Context (Join-Path $Context.Runtime ('.publish-' + [Guid]::NewGuid().ToString('N') + '.tmp'))
    $backup = Assert-RuntimeTarget $Context (Join-Path $Context.Runtime ('.replace-' + [Guid]::NewGuid().ToString('N') + '.tmp'))
    $bytes = [Text.Encoding]::UTF8.GetBytes(($Value | ConvertTo-Json -Depth 12 -Compress))
    $stream = $null
    try {
        $stream = [IO.File]::Open($temp, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true); $stream.Dispose(); $stream = $null
        $parsed = Get-Content -LiteralPath $temp -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
        if(-not(Test-LauncherStateValue $Context $parsed)){throw 'Serialized launcher state validation failed.'}
        if (Test-Path -LiteralPath $target) { [IO.File]::Replace($temp, $target, $backup, $true) }
        else { [IO.File]::Move($temp, $target) }
    } finally {
        if ($null -ne $stream) { $stream.Dispose() }
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
        if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Force }
    }
}

function Read-LauncherJson($Context, [string]$Path) {
    $target = Assert-RuntimeTarget $Context $Path
    if (-not (Test-Path -LiteralPath $target)) { return $null }
    try {
        $raw = Get-Content -LiteralPath $target -Raw -ErrorAction Stop
        if ($raw.Length -gt 65536) { throw 'oversized' }
        return $raw | ConvertFrom-Json -ErrorAction Stop
    } catch { throw 'Launcher state is malformed; evidence was preserved and no ownership was granted.' }
}

function Test-StateHeader($Context, $State) {
    if ($null -eq $State) { return $false }
    $generation = 0
    if (-not [int]::TryParse([string]$State.generation, [ref]$generation)) { return $false }
    return $State.version -eq 1 -and $State.repository_fingerprint -ceq $Context.Fingerprint -and
        $State.repository -ceq $Context.Repository -and $State.nonce -cmatch '^[0-9a-f]{32}$' -and $generation -gt 0
}

function Get-ProcessCreationUtc([int]$ProcessId) {
    return (Get-Process -Id $ProcessId -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')
}

function Get-ProcessEvidence([int]$ProcessId, [string]$Role, [string]$Nonce, [string]$Fingerprint, [string]$Script, [int]$Port, [int]$Generation) {
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction Stop
    return [pscustomobject]@{
        role=$Role; pid=$ProcessId; parent_pid=[int]$cim.ParentProcessId
        creation_utc=Get-ProcessCreationUtc $ProcessId; executable=$cim.ExecutablePath
        nonce=$Nonce; repository_fingerprint=$Fingerprint
        script=(Get-Item -LiteralPath $Script -Force).FullName; port=$Port; generation=$Generation
    }
}

function Get-DescendantProcessIds([int]$RootProcessId, [string]$RootCreationUtc, $Relationships=$null, [scriptblock]$IdentityResolver=$null) {
    $rootCreated=[DateTime]::MinValue
    if(-not[DateTime]::TryParse($RootCreationUtc,[ref]$rootCreated)){throw 'Root process creation identity is invalid.'}
    if($null -eq $Relationships){$Relationships=@(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId)}
    if($null -eq $IdentityResolver){$IdentityResolver={param([int]$CandidateId)
        try{
            $candidateCim=Get-CimInstance Win32_Process -Filter ('ProcessId='+$CandidateId) -ErrorAction Stop
            $candidateProcess=Get-Process -Id $CandidateId -ErrorAction Stop
            return [pscustomobject]@{pid=$CandidateId;parent_pid=[int]$candidateCim.ParentProcessId;creation_utc=$candidateProcess.StartTime.ToUniversalTime().ToString('o');executable=[string]$candidateCim.ExecutablePath}
        }catch{if(Get-Process -Id $CandidateId -ErrorAction SilentlyContinue){throw 'Descendant process identity is ambiguous.'};return $null}
    }}
    $found = New-Object System.Collections.Generic.List[int]
    $queued = @{$RootProcessId=$rootCreated}
    $queue = New-Object System.Collections.Generic.Queue[int]; $queue.Enqueue($RootProcessId)
    while ($queue.Count -gt 0) {
        $parent = $queue.Dequeue()
        foreach ($child in @($Relationships | Where-Object { $_.ParentProcessId -eq $parent })) {
            $childId = [int]$child.ProcessId
            if($childId -le 0 -or $childId -eq $RootProcessId -or $found.Contains($childId)){throw 'Descendant process relationships are ambiguous.'}
            $identity=& $IdentityResolver $childId
            if($null -eq $identity){continue}
            $required=@('pid','parent_pid','creation_utc','executable');if(-not(Test-ObjectProperties $identity $required) -or [int]$identity.pid -ne $childId -or [int]$identity.parent_pid -ne $parent -or [string]::IsNullOrWhiteSpace([string]$identity.executable)){throw 'Descendant process identity is ambiguous.'}
            $childCreated=[DateTime]::MinValue;if(-not[DateTime]::TryParse([string]$identity.creation_utc,[ref]$childCreated)){throw 'Descendant process identity is ambiguous.'}
            if($childCreated -lt [DateTime]$queued[$parent]){continue}
            $found.Add($childId);$queued[$childId]=$childCreated;$queue.Enqueue($childId)
        }
    }
    return @($found)
}

function Get-PortOwnerIds([int]$Port) {
    return @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
}

function Get-ExclusiveLoopbackListener([int]$Port) {
    $listeners=@(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
    if($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1'){return $null}
    return $listeners[0]
}

function Test-ProcessEvidence($Context, $Evidence, [switch]$RequirePort) {
    try {
        if ($Evidence.pid -le 0 -or $Evidence.generation -le 0 -or $Evidence.nonce -cnotmatch '^[0-9a-f]{32}$' -or $Evidence.repository_fingerprint -cne $Context.Fingerprint) { return $false }
        if (@('api', 'frontend') -cnotcontains [string]$Evidence.role) { return $false }
        if (($Evidence.role -eq 'api' -and $Evidence.port -ne 8000) -or ($Evidence.role -eq 'frontend' -and $Evidence.port -ne 5173)) { return $false }
        $expectedExecutable=(Get-Command powershell.exe -ErrorAction Stop).Source
        $expectedScript=Join-Path $Context.Repository $(if($Evidence.role -eq 'api'){'scripts\start-api.ps1'}else{'scripts\frontend-dev.ps1'})
        $expectedScript=(Get-Item -LiteralPath $expectedScript -Force -ErrorAction Stop).FullName
        if(-not([string]$Evidence.executable).Equals($expectedExecutable,[StringComparison]::OrdinalIgnoreCase) -or -not([string]$Evidence.script).Equals($expectedScript,[StringComparison]::OrdinalIgnoreCase)){return $false}
        $cim = Get-CimInstance Win32_Process -Filter ('ProcessId=' + [int]$Evidence.pid) -ErrorAction Stop
        if (-not([string]$cim.ExecutablePath).Equals([string]$Evidence.executable,[StringComparison]::OrdinalIgnoreCase) -or [int]$cim.ParentProcessId -ne [int]$Evidence.parent_pid -or (Get-ProcessCreationUtc ([int]$Evidence.pid)) -cne $Evidence.creation_utc) { return $false }
        $scriptPath = (Get-Item -LiteralPath $Evidence.script -Force -ErrorAction Stop).FullName
        if ($scriptPath -cne [string]$Evidence.script) { return $false }
        if($cim.CommandLine.IndexOf([string]$Evidence.nonce,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or $cim.CommandLine.IndexOf([string]$Evidence.repository_fingerprint,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or $cim.CommandLine.IndexOf([string]$Evidence.script,[StringComparison]::OrdinalIgnoreCase) -lt 0){return $false}
        if ($RequirePort) {
            $tree = @([int]$Evidence.pid) + @(Get-DescendantProcessIds ([int]$Evidence.pid) ([string]$Evidence.creation_utc))
            $listener=Get-ExclusiveLoopbackListener ([int]$Evidence.port)
            if($null -eq $listener -or $tree -notcontains [int]$listener.OwningProcess){return $false}
        }
        return $true
    } catch { return $false }
}

function Invoke-JsonReadinessProbe([string]$Uri,[int]$Seconds=2) {
    try {
        $response=Invoke-WebRequest -UseBasicParsing -Uri $Uri -TimeoutSec $Seconds -MaximumRedirection 0
        if($response.StatusCode -ne 200 -or [string]$response.Headers['Content-Type'] -notmatch '^application/json(?:;|$)'){return $false}
        $value=$response.Content|ConvertFrom-Json -ErrorAction Stop
        $properties=@($value.PSObject.Properties.Name)
        return $properties.Count -eq 1 -and $properties[0] -ceq 'status' -and $value.status -ceq 'ready'
    }catch{return $false}
}

function Invoke-FrontendIdentityProbe([int]$Seconds=2) {
    try{
        $response=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5173/' -TimeoutSec $Seconds -MaximumRedirection 0
        if($response.StatusCode -ne 200 -or [string]$response.Headers['Content-Type'] -notmatch '^text/html(?:;|$)'){return $false}
        if($response.Content -notmatch '<title>Second Brain</title>' -or $response.Content -notmatch '<div id="root"></div>' -or $response.Content -notmatch 'src="/src/main\.tsx"'){return $false}
        return Invoke-JsonReadinessProbe 'http://127.0.0.1:5173/api/ready' $Seconds
    }catch{return $false}
}

function Invoke-HttpProbe([string]$Uri,[int]$Seconds=2) {
    if($Uri -eq 'http://127.0.0.1:8000/ready' -or $Uri -eq 'http://127.0.0.1:5173/api/ready'){return Invoke-JsonReadinessProbe $Uri $Seconds}
    if($Uri -eq 'http://127.0.0.1:5173/'){return Invoke-FrontendIdentityProbe $Seconds}
    return $false
}

function Wait-HttpProbe([string]$Uri, [int]$Attempts = 30) {
    for ($attempt=0; $attempt -lt $Attempts; $attempt++) { if (Invoke-HttpProbe $Uri) { return $true }; Start-Sleep -Seconds 1 }
    return $false
}

function Test-RoleProbe([string]$Role) {
    if ($Role -eq 'api') { return Invoke-JsonReadinessProbe 'http://127.0.0.1:8000/ready' }
    if ($Role -eq 'frontend') { return Invoke-FrontendIdentityProbe }
    return $false
}

function Test-ReusableServiceIdentity($Context,[string]$Role) {
    try{
        $port=$(if($Role -eq 'api'){8000}elseif($Role -eq 'frontend'){5173}else{return $false})
        $listener=Get-ExclusiveLoopbackListener $port;if($null -eq $listener -or -not(Test-RoleProbe $Role)){return $false}
        $expectedScript=(Get-Item -LiteralPath (Join-Path $Context.Repository $(if($Role -eq 'api'){'scripts\start-api.ps1'}else{'scripts\frontend-dev.ps1'})) -Force).FullName
        $expectedPowerShell=(Get-Command powershell.exe).Source;$current=[int]$listener.OwningProcess;$childCreated=$null
        for($depth=0;$depth -lt 32 -and $current -gt 0;$depth++){
            $cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+$current) -ErrorAction Stop;$created=(Get-Process -Id $current -ErrorAction Stop).StartTime.ToUniversalTime()
            if($null -ne $childCreated -and $created -gt $childCreated){return $false}
            if(([string]$cim.ExecutablePath).Equals($expectedPowerShell,[StringComparison]::OrdinalIgnoreCase) -and $cim.CommandLine.IndexOf($expectedScript,[StringComparison]::OrdinalIgnoreCase) -ge 0){return $true}
            $childCreated=$created;$current=[int]$cim.ParentProcessId
        }
        return $false
    }catch{return $false}
}

function Assert-Prerequisites($Context) {
    if ($PSVersionTable.PSVersion.Major -ne 5 -or $PSVersionTable.PSVersion.Minor -lt 1) { throw 'Windows PowerShell 5.1 is required.' }
    foreach ($command in @('powershell.exe', 'docker.exe', 'node.exe', 'npm.cmd')) {
        if (-not (Get-Command $command -ErrorAction SilentlyContinue)) { throw "Required runtime is unavailable: $command" }
    }
    $python = Join-Path $Context.Repository '.venv\Scripts\python.exe'
    foreach ($path in @($python, (Join-Path $Context.Repository 'frontend\node_modules'), (Join-Path $Context.Repository 'frontend\package-lock.json'))) {
        if (-not (Test-Path -LiteralPath $path)) { throw 'An installed project dependency is missing.' }
    }
    $version = (& $python --version 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^Python 3\.12\.') { throw 'The project environment must use Python 3.12.' }
    $compose = & docker compose version 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $compose) { throw 'Docker Compose v2 is unavailable.' }
}

function Start-DockerDesktopExplicitly {
    $candidates = @((Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'), (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'))
    $executable = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $executable) { throw 'Docker Desktop was requested but its trusted executable was not found.' }
    Start-Process -FilePath $executable -WindowStyle Hidden | Out-Null
}

function Wait-Docker([int]$Attempts = 30) {
    for ($attempt=0; $attempt -lt $Attempts; $attempt++) { & docker info *> $null; if ($LASTEXITCODE -eq 0) { return $true }; Start-Sleep -Seconds 2 }
    return $false
}

function Open-LauncherBrowser {
    try{Start-Process 'http://127.0.0.1:5173/'|Out-Null;return $true}catch{Write-Warning 'Second Brain remains ready, but the default browser could not be opened.';return $false}
}

function Assert-DatabaseIdentity($Context) {
    $python = Join-Path $Context.Repository '.venv\Scripts\python.exe'
    $code = @'
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
url = "postgresql+psycopg://second_brain:change-me@127.0.0.1:5433/second_brain"
parsed = make_url(url)
assert parsed.host == "127.0.0.1" and parsed.port == 5433
assert parsed.database == "second_brain"
engine = create_engine(url)
try:
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT current_database()")) == "second_brain"
finally:
    engine.dispose()
'@
    $code | & $python - *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Parsed or live development database identity is not 127.0.0.1:5433/second_brain.' }
}

function Get-DatabaseContainerIdentity($Context) {
    Push-Location $Context.Repository
    try {
        $env:POSTGRES_PORT = '5433'
        $ids = @((& docker compose --env-file .env.example ps --all -q db | Out-String) -split "`r?`n" | Where-Object { $_.Trim() })
        if($LASTEXITCODE -ne 0){throw 'Database container discovery failed.'}
        if($ids.Count -eq 0){return $null}
        if($ids.Count -ne 1){throw 'Database container discovery is ambiguous.'}
        $items = @(& docker inspect $ids[0] 2>$null | ConvertFrom-Json)
        if ($LASTEXITCODE -ne 0 -or $items.Count -ne 1) { throw 'Database container inspection failed.' }
        $container = $items[0]; $labels = $container.Config.Labels
        $volume = @($container.Mounts | Where-Object { $_.Type -eq 'volume' -and $_.Name -eq 'second-brain_postgres_data' -and $_.Destination -eq '/var/lib/postgresql/data' })
        $configured=@($container.HostConfig.PortBindings.'5432/tcp')
        $published = @($container.NetworkSettings.Ports.'5432/tcp')
        if ($labels.'com.docker.compose.project' -ne 'second-brain' -or $labels.'com.docker.compose.service' -ne 'db' -or
            $labels.'com.docker.compose.project.working_dir' -cne $Context.Repository -or $container.Config.Image -ne 'pgvector/pgvector:0.8.5-pg16-bookworm' -or
            $volume.Count -ne 1 -or $configured.Count -ne 1 -or $configured[0].HostIp -ne '127.0.0.1' -or $configured[0].HostPort -ne '5433' -or
            ($container.State.Running -and ($published.Count -ne 1 -or $published[0].HostIp -ne '127.0.0.1' -or $published[0].HostPort -ne '5433'))) {
            throw 'Compose database service identity is unexpected.'
        }
        return [pscustomobject]@{
            id=[string]$container.Id;running=[bool]$container.State.Running;health=[string]$container.State.Health.Status
            started_utc=[string]$container.State.StartedAt;finished_utc=[string]$container.State.FinishedAt;restart_count=[int]$container.RestartCount
            configured_binding='127.0.0.1:5433:5432';published_binding=$(if($container.State.Running){'127.0.0.1:5433:5432'}else{$null})
        }
    } finally { Pop-Location }
}

function Test-DatabasePreLifecycleMatch($Database,$Current) {
    return $null -ne $Database -and $null -ne $Current -and $Current.id -ceq $Database.id -and -not $Current.running -and
        $Current.started_utc -ceq $Database.pre_started_utc -and $Current.finished_utc -ceq $Database.pre_finished_utc -and $Current.restart_count -eq $Database.pre_restart_count
}

function Test-DatabaseStartTransition($Database,$After) {
    try{
        if($null -eq $Database -or $null -eq $After -or $After.id -cne $Database.id -or -not $After.running -or $After.started_utc -ceq $Database.pre_started_utc -or $After.restart_count -ne $Database.pre_restart_count){return $false}
        if([string]::IsNullOrWhiteSpace([string]$Database.start_call_utc)){return $false}
        return [DateTime]::Parse($After.started_utc).ToUniversalTime() -ge [DateTime]::Parse($Database.start_call_utc).ToUniversalTime()
    }catch{return $false}
}

function New-LaunchState($Context, [string]$Nonce) {
    return [ordered]@{ version=1; repository=$Context.Repository; repository_fingerprint=$Context.Fingerprint; nonce=$Nonce; generation=1; phase='starting'; created_utc=[DateTime]::UtcNow.ToString('o'); launcher_pid=$PID; database=$null; services=@(); processes=@(); logs=@(); pending=$null; shutdown=$null }
}

function Add-ServiceClassification($State, [string]$Role, [string]$Classification) {
    if ($script:Classifications -cnotcontains $Classification) { throw 'Invalid launcher service classification.' }
    if (@($State.services | Where-Object { $_.role -eq $Role }).Count -ne 0) { throw 'A service was classified more than once.' }
    $State.services += [pscustomobject]@{ role=$Role; classification=$Classification }
}

function Start-LauncherProcess($Context, $State, [string]$Role, [string]$Script, [int]$Port) {
    $canonicalScript = (Get-Item -LiteralPath $Script -Force -ErrorAction Stop).FullName
    $State.generation += 1; $State.phase='creating'; $State.pending=[ordered]@{role=$Role;script=$canonicalScript;port=$Port;generation=$State.generation;status='prepared'}
    Write-LauncherJsonAtomic $Context $Context.Startup $State
    $State.generation += 1; $State.pending.generation=$State.generation; $State.pending.status='launching'
    Write-LauncherJsonAtomic $Context $Context.Startup $State
    $log = Assert-RuntimeTarget $Context (Join-Path $Context.Runtime ($State.nonce + '-' + $Role + '.status.log'))
    if (Test-Path -LiteralPath $log) { throw 'Owned log path already exists.' }
    $arguments = @('-NoLogo','-NoProfile','-NonInteractive','-File',('"'+$canonicalScript+'"'),'-LauncherNonce',$State.nonce,'-LauncherFingerprint',$Context.Fingerprint)
    $process = Start-Process -FilePath (Get-Command powershell.exe).Source -ArgumentList $arguments -WorkingDirectory $Context.Repository -WindowStyle Hidden -PassThru
    $evidence = Get-ProcessEvidence $process.Id $Role $State.nonce $Context.Fingerprint $canonicalScript $Port ([int]$State.pending.generation)
    $line = [Text.Encoding]::UTF8.GetBytes(('version=1 role='+$Role+' state=started'+[Environment]::NewLine))
    $stream = [IO.File]::Open($log,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    try { $stream.Write($line,0,$line.Length); $stream.Flush($true) } finally { $stream.Dispose() }
    $State.processes += $evidence; $State.logs += @($log); Add-ServiceClassification $State $Role 'created_current'
    $State.generation += 1; $State.pending=$null; $State.phase='created'; Write-LauncherJsonAtomic $Context $Context.Startup $State
    return $evidence
}

function Resolve-PendingProcess($Context, $State) {
    if ($null -eq $State.pending) { return $false }
    $pending=$State.pending
    if ($pending.generation -ne $State.generation -or $pending.status -ne 'launching' -or @('api','frontend') -cnotcontains [string]$pending.role -or -not (Test-Path -LiteralPath $pending.script)) { return $false }
    $matches=@(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like ('*'+$State.nonce+'*') -and $_.CommandLine -like ('*'+$Context.Fingerprint+'*') -and $_.CommandLine -like ('*'+$pending.script+'*') })
    if ($matches.Count -ne 1) { return $false }
    $evidence=Get-ProcessEvidence ([int]$matches[0].ProcessId) $pending.role $State.nonce $Context.Fingerprint $pending.script ([int]$pending.port) ([int]$pending.generation)
    $log=Assert-RuntimeTarget $Context (Join-Path $Context.Runtime ($State.nonce+'-'+$pending.role+'.status.log'))
    if (-not (Test-ProcessEvidence $Context $evidence)) { return $false }
    if (-not (Test-Path -LiteralPath $log)) {
        $line=[Text.Encoding]::UTF8.GetBytes(('version=1 role='+$pending.role+' state=recovered'+[Environment]::NewLine))
        $stream=[IO.File]::Open($log,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
        try{$stream.Write($line,0,$line.Length);$stream.Flush($true)}finally{$stream.Dispose()}
    }
    $State.processes += $evidence; $State.logs += @($log); Add-ServiceClassification $State $pending.role 'created_current'
    $State.generation += 1; $State.pending=$null; $State.phase='created'; Write-LauncherJsonAtomic $Context $Context.Startup $State
    return $true
}

function Test-ManifestStructure($Context,$Manifest) {
    if (-not (Test-LauncherStateValue $Context $Manifest) -or @('ready','stopping') -cnotcontains [string]$Manifest.phase -or $null -ne $Manifest.pending) { return $false }
    foreach ($role in @('database','api','frontend')) {
        $entry=@($Manifest.services | Where-Object { $_.role -eq $role })
        if ($entry.Count -ne 1 -or $script:Classifications -cnotcontains [string]$entry[0].classification -or $entry[0].classification -eq 'unrelated_ambiguous') { return $false }
    }
    $databaseService=@($Manifest.services|Where-Object{$_.role -eq 'database'})[0]
    if($null -eq $Manifest.database -or [bool]$Manifest.database.owned_start -ne ($databaseService.classification -in @('created_current','previously_owned'))){return $false}
    foreach($role in @('api','frontend')){
        $service=@($Manifest.services|Where-Object{$_.role -eq $role})[0]
        $roleProcesses=@($Manifest.processes|Where-Object{$_.role -eq $role})
        $expectsOwned=$service.classification -in @('created_current','previously_owned')
        if(($expectsOwned -and $roleProcesses.Count -ne 1) -or (-not $expectsOwned -and $roleProcesses.Count -ne 0)){return $false}
    }
    foreach ($process in @($Manifest.processes)){if($process.generation -gt $Manifest.generation){return $false}}
    if(@($Manifest.logs).Count -ne @($Manifest.processes).Count){return $false}
    return $true
}

function Test-ManifestOwnership($Context, $Manifest) {
    if(-not(Test-ManifestStructure $Context $Manifest) -or $Manifest.phase -ne 'ready'){return $false}
    foreach($process in @($Manifest.processes)){if(-not(Test-ProcessEvidence $Context $process -RequirePort) -or -not(Test-RoleProbe $process.role)){return $false}}
    return $true
}

function Test-ManifestStopAuthority($Context,$Manifest) {
    if(-not(Test-ManifestStructure $Context $Manifest)){return $false}
    if($Manifest.phase -eq 'ready'){foreach($process in @($Manifest.processes)){if(-not(Test-ProcessEvidence $Context $process -RequirePort) -or -not(Test-RoleProbe $process.role)){return $false}}}
    else{foreach($tree in @($Manifest.shutdown.trees)){foreach($node in @($tree.nodes)){if(Get-Process -Id ([int]$node.pid) -ErrorAction SilentlyContinue){try{$cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$node.pid) -ErrorAction Stop;if((Get-ProcessCreationUtc ([int]$node.pid)) -cne $node.creation_utc -or -not([string]$cim.ExecutablePath).Equals([string]$node.executable,[StringComparison]::OrdinalIgnoreCase)){return $false}}catch{return $false}}}}}
    return $true
}

function Test-StartupSupersededByManifest($Context,$Startup,$Manifest) {
    if(-not(Test-StateHeader $Context $Startup) -or -not(Test-ManifestOwnership $Context $Manifest)){return $false}
    if($Startup.nonce -cne $Manifest.nonce -or $Startup.generation -ge $Manifest.generation -or $null -ne $Startup.pending){return $false}
    foreach($process in @($Startup.processes)){
        $match=@($Manifest.processes|Where-Object{$_.role -eq $process.role -and $_.pid -eq $process.pid -and $_.creation_utc -ceq $process.creation_utc -and $_.nonce -ceq $process.nonce -and $_.generation -eq $process.generation})
        if($match.Count -ne 1){return $false}
    }
    return $true
}

function Get-VerifiedProcessTreeEvidence($Context,$Evidence,[switch]$CurrentLaunch) {
    if($CurrentLaunch){$valid=(Test-ProcessEvidence $Context $Evidence) -and $Evidence.parent_pid -eq $PID}else{$valid=(Test-ProcessEvidence $Context $Evidence -RequirePort) -and (Test-RoleProbe $Evidence.role)}
    if(-not $valid){throw 'Process tree ownership is ambiguous.'}
    $ids=@([int]$Evidence.pid)+@(Get-DescendantProcessIds ([int]$Evidence.pid) ([string]$Evidence.creation_utc));$nodes=@();$byId=@{}
    foreach($processId in $ids){
        $cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+$processId) -ErrorAction Stop;$process=Get-Process -Id $processId -ErrorAction Stop
        $node=[pscustomobject]@{pid=[int]$processId;parent_pid=[int]$cim.ParentProcessId;creation_utc=$process.StartTime.ToUniversalTime().ToString('o');executable=[string]$cim.ExecutablePath}
        if([string]::IsNullOrWhiteSpace($node.executable)){throw 'Process tree executable identity is unavailable.'};$nodes+=@($node);$byId[[int]$processId]=$node
    }
    foreach($node in $nodes|Where-Object{$_.pid -ne [int]$Evidence.pid}){if(-not $byId.ContainsKey([int]$node.parent_pid)){throw 'Process ancestry escaped the verified tree.'};if([DateTime]::Parse($node.creation_utc) -lt [DateTime]::Parse($byId[[int]$node.parent_pid].creation_utc)){throw 'Process ancestry creation times are inconsistent.'}}
    $tree=[pscustomobject]@{role=$Evidence.role;root_pid=[int]$Evidence.pid;port=[int]$Evidence.port;nodes=$nodes};if(-not(Test-ProcessTreeEvidenceValue $tree)){throw 'Process tree evidence is invalid.'};return $tree
}

function Stop-JournaledProcessTree($Context,$Evidence,$Tree,[int]$GraceSeconds=5) {
    if($Tree.role -cne $Evidence.role -or $Tree.root_pid -ne $Evidence.pid -or $Tree.port -ne $Evidence.port){throw 'Shutdown tree does not match process ownership.'}
    $handles=@{}
    foreach($node in @($Tree.nodes)){
        $process=Get-Process -Id ([int]$node.pid) -ErrorAction SilentlyContinue
        if($process){$cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$node.pid) -ErrorAction Stop;if($process.StartTime.ToUniversalTime().ToString('o') -cne $node.creation_utc -or -not([string]$cim.ExecutablePath).Equals([string]$node.executable,[StringComparison]::OrdinalIgnoreCase)){throw 'Journaled process identity changed; shutdown was refused.'};$handles[[int]$node.pid]=$process}
    }
    foreach($node in @($Tree.nodes|Where-Object{$_.pid -ne $Tree.root_pid})){if($handles.ContainsKey([int]$node.pid) -and $handles.ContainsKey([int]$node.parent_pid)){if([DateTime]::Parse($node.creation_utc) -lt [DateTime]::Parse((@($Tree.nodes|Where-Object{$_.pid -eq $node.parent_pid})[0]).creation_utc)){throw 'Journaled ancestry is inconsistent.'}}}
    if($handles.ContainsKey([int]$Tree.root_pid)){if(-not(Test-ProcessEvidence $Context $Evidence)){throw 'Root identity changed before graceful shutdown.'};$root=$handles[[int]$Tree.root_pid];if($root.StartTime.ToUniversalTime().ToString('o') -cne $Evidence.creation_utc){throw 'Root handle identity changed before graceful shutdown.'};$root.CloseMainWindow()|Out-Null}
    for($attempt=0;$attempt -lt $GraceSeconds;$attempt++){if(@($Tree.nodes|Where-Object{Get-Process -Id ([int]$_.pid) -ErrorAction SilentlyContinue}).Count -eq 0){break};Start-Sleep -Seconds 1}
    $reverseNodes=@($Tree.nodes);[array]::Reverse($reverseNodes);foreach($node in $reverseNodes){$handle=$handles[[int]$node.pid];if($null -ne $handle -and -not $handle.HasExited){try{$handle.Kill()}catch{if(-not $handle.HasExited){throw}}}}
    for($attempt=0;$attempt -lt 5;$attempt++){if(@($Tree.nodes|Where-Object{Get-Process -Id ([int]$_.pid) -ErrorAction SilentlyContinue}).Count -eq 0){break};Start-Sleep -Seconds 1}
    $remaining=@($Tree.nodes|Where-Object{Get-Process -Id ([int]$_.pid) -ErrorAction SilentlyContinue})
    if($remaining.Count -ne 0 -or @(Get-PortOwnerIds ([int]$Tree.port)).Count -ne 0 -or (Test-RoleProbe $Tree.role)){throw 'Owned process tree or listener did not close; ownership evidence was preserved.'}
}

function Stop-VerifiedProcessTree($Context, $Evidence, [int]$GraceSeconds=5, [switch]$CurrentLaunch) {
    if($CurrentLaunch){$verified=(Test-ProcessEvidence $Context $Evidence) -and $Evidence.parent_pid -eq $PID}
    else{$verified=(Test-ProcessEvidence $Context $Evidence -RequirePort) -and (Test-RoleProbe $Evidence.role)}
    if (-not $verified) { throw 'Process ownership is ambiguous; no process was stopped.' }
    $descendants=@()
    foreach($processId in @(Get-DescendantProcessIds ([int]$Evidence.pid) ([string]$Evidence.creation_utc))){
        try{
            $cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$processId) -ErrorAction Stop
            $executable=[string]$cim.ExecutablePath
            if([string]::IsNullOrWhiteSpace($executable)){throw 'Descendant executable identity is unavailable.'}
            $descendants+=@([pscustomobject]@{pid=[int]$processId;creation_utc=Get-ProcessCreationUtc ([int]$processId);executable=$executable})
        }catch{if(Get-Process -Id ([int]$processId) -ErrorAction SilentlyContinue){throw 'Descendant identity is ambiguous; shutdown was refused.'}}
    }
    try{(Get-Process -Id ([int]$Evidence.pid) -ErrorAction Stop).CloseMainWindow()|Out-Null}catch{}
    for($attempt=0;$attempt -lt $GraceSeconds;$attempt++) {
        $remaining=@(@([int]$Evidence.pid)+@($descendants|ForEach-Object{$_.pid}) | Where-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue })
        if($remaining.Count -eq 0){return}; Start-Sleep -Seconds 1
    }
    foreach($child in @($descendants|Sort-Object pid -Descending)){
        $liveChild=Get-Process -Id ([int]$child.pid) -ErrorAction SilentlyContinue
        if($liveChild){
            try{
                $cim=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$child.pid) -ErrorAction Stop;$executable=[string]$cim.ExecutablePath
                if([string]::IsNullOrWhiteSpace($executable) -or -not $executable.Equals([string]$child.executable,[StringComparison]::OrdinalIgnoreCase) -or (Get-ProcessCreationUtc ([int]$child.pid)) -cne $child.creation_utc){throw 'Descendant identity changed; forced termination was refused.'}
                $liveChild.Kill()
            }catch{if(Get-Process -Id ([int]$child.pid) -ErrorAction SilentlyContinue){throw}}
        }
    }
    $liveRoot=Get-Process -Id ([int]$Evidence.pid) -ErrorAction SilentlyContinue
    if($liveRoot){
        if(-not(Test-ProcessEvidence $Context $Evidence)){if(Get-Process -Id ([int]$Evidence.pid) -ErrorAction SilentlyContinue){throw 'Root process identity changed; forced termination was refused.'}}
        else{try{$liveRoot.Kill()}catch{if(Get-Process -Id ([int]$Evidence.pid) -ErrorAction SilentlyContinue){throw}}}
    }
}

function Assert-DatabaseStopOwnership($Context,$Manifest) {
    if(-not $Manifest.database.owned_start){return}
    $current=Test-DatabaseLifecycleOwnership $Context $Manifest.database -AllowStopped
    if($current.running){Assert-DatabaseIdentity $Context}
}

function Test-DatabaseLifecycleOwnership($Context,$Database,[switch]$AllowStopped) {
    throw 'Database shutdown ownership has no independently verifiable causation protocol.'
}

function Assert-ManifestDatabaseIdentity($Context,$Manifest) {
    $current=Get-DatabaseContainerIdentity $Context
    if($null -eq $current -or $null -eq $Manifest.database -or $current.id -cne $Manifest.database.id -or -not $current.running -or $current.health -ne 'healthy'){throw 'Persisted database service identity changed.'}
    if($Manifest.database.owned_start){$null=Test-DatabaseLifecycleOwnership $Context $Manifest.database}
    elseif($current.started_utc -cne $Manifest.database.post_started_utc -or $current.restart_count -ne $Manifest.database.post_restart_count){throw 'Reused database lifecycle changed.'}
    Assert-DatabaseIdentity $Context
    return $current
}

function Remove-OwnedClosedLogs($Context,$Manifest) {
    foreach($log in @($Manifest.logs)){
        $target=Assert-RuntimeTarget $Context $log; $pattern='^'+[regex]::Escape($Manifest.nonce)+'-(api|frontend)\.status\.log$'
        if([IO.Path]::GetFileName($target) -cnotmatch $pattern){throw 'Log retention ownership is invalid.'}
        if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
    }
}

Export-ModuleMember -Function *
