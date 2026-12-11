[CmdletBinding()]
param([switch]$StartDockerDesktop, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Launcher.Common.psm1') -Force
$context = Get-LauncherContext $PSScriptRoot
$lock = Enter-LauncherLock $context
$created = @()
$databaseStarted = $false
$state = $null
$resumeStartup = $false
try {
    Assert-Prerequisites $context
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        if (-not $StartDockerDesktop) { throw 'Docker is unavailable. Start Docker Desktop, or rerun with -StartDockerDesktop.' }
        Start-DockerDesktopExplicitly
        if (-not (Wait-Docker)) { throw 'Docker Desktop did not become ready within 60 seconds.' }
    }

    $existing = Read-LauncherJson $context $context.Manifest
    if ($existing) {
        if (-not (Test-ManifestOwnership $context $existing)) {
            throw 'Existing launcher state is stale, malformed, or ambiguous. Evidence was preserved.'
        }
        $null=Assert-ManifestDatabaseIdentity $context $existing
        if(Test-Path -LiteralPath $context.Startup){
            $superseded=Read-LauncherJson $context $context.Startup
            if(-not(Test-StartupSupersededByManifest $context $superseded $existing)){throw 'Manifest and startup evidence conflict. Both were preserved and startup was refused.'}
            Remove-Item -LiteralPath $context.Startup -Force
        }
        $classificationChanged=$false
        foreach($service in @($existing.services)){if($service.classification -eq 'created_current'){$service.classification='previously_owned';$classificationChanged=$true}}
        if($classificationChanged){$existing.generation+=1;Write-LauncherJsonAtomic $context $context.Manifest $existing}
        Write-Host 'Second Brain is already running with verified previous launcher ownership.'
        if(-not $NoBrowser){$null=Open-LauncherBrowser}
        exit 0
    }

    if (Test-Path -LiteralPath $context.Startup) {
        $interrupted = Read-LauncherJson $context $context.Startup
        if (-not (Test-LauncherStateValue $context $interrupted)) { throw 'Interrupted startup evidence is invalid. It was preserved.' }
        if($interrupted.phase -eq 'starting' -and $interrupted.generation -eq 1 -and $null -eq $interrupted.database -and $null -eq $interrupted.pending -and @($interrupted.services).Count -eq 0 -and @($interrupted.processes).Count -eq 0 -and @($interrupted.logs).Count -eq 0){
            Remove-Item -LiteralPath $context.Startup -Force
            $interrupted=$null
        }
        if($null -ne $interrupted){
        if($null -ne $interrupted.pending -and $interrupted.pending.status -eq 'prepared'){
            $interrupted.generation+=1;$interrupted.pending=$null;$interrupted.phase='created';Write-LauncherJsonAtomic $context $context.Startup $interrupted
        } elseif ($null -ne $interrupted.pending -and -not (Resolve-PendingProcess $context $interrupted)) {
            throw 'Interrupted process creation is ambiguous. Evidence was preserved and startup was refused.'
        }
        $complete = @($interrupted.services | Where-Object { $_.role -in @('database','api','frontend') }).Count -eq 3
        $ownedValid = $true
        foreach ($process in @($interrupted.processes)) {
            if (-not (Test-ProcessEvidence $context $process -RequirePort) -or -not (Test-RoleProbe $process.role)) { $ownedValid = $false }
        }
        if ($complete -and $ownedValid -and (Invoke-HttpProbe 'http://127.0.0.1:8000/ready') -and
            (Invoke-HttpProbe 'http://127.0.0.1:5173/') -and (Invoke-HttpProbe 'http://127.0.0.1:5173/api/ready')) {
            $null=Assert-ManifestDatabaseIdentity $context $interrupted
            $interrupted.phase='ready'; $interrupted.generation += 1; $interrupted.ready_utc=[DateTime]::UtcNow.ToString('o')
            foreach ($service in @($interrupted.services)) {
                if ($service.classification -eq 'created_current') { $service.classification = 'previously_owned' }
            }
            Write-LauncherJsonAtomic $context $context.Manifest $interrupted
            Remove-Item -LiteralPath $context.Startup -Force
            Write-Host 'Recovered completely verified interrupted launcher ownership.'
            if(-not $NoBrowser){$null=Open-LauncherBrowser}
            exit 0
        }
        if(-not $ownedValid){throw 'Interrupted startup evidence is incomplete or ambiguous. It was preserved and startup was refused.'}
        $state=$interrupted;$resumeStartup=$true
        foreach($service in @($state.services)){if($service.classification -eq 'created_current'){$service.classification='previously_owned'}}
        $state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state
        foreach($process in @($state.processes)){$created+=$process}
        $databaseStarted=[bool]$state.database.owned_start
        }
    }

    if(-not $resumeStartup){
      $nonce=[Guid]::NewGuid().ToString('N'); $state=New-LaunchState $context $nonce
      Write-LauncherJsonAtomic $context $context.Startup $state
      $dbBefore=Get-DatabaseContainerIdentity $context
      if ($null -eq $dbBefore) { throw 'The expected existing database container is absent; creation or recreation is refused.' }
      if (-not $dbBefore.running) {
        $state.generation+=1;$state.phase='database_start_pending'
        $intentUtc=[DateTime]::UtcNow.ToString('o')
        $state.database=[ordered]@{id=$dbBefore.id;owned_start=$false;start_intent=$true;pre_running=$false;generation=$state.generation;pre_started_utc=$dbBefore.started_utc;pre_finished_utc=$dbBefore.finished_utc;pre_restart_count=$dbBefore.restart_count;intent_utc=$intentUtc;start_call_utc=$null;post_started_utc=$null;post_restart_count=$null}
        Write-LauncherJsonAtomic $context $context.Startup $state
        $immediateBefore=Get-DatabaseContainerIdentity $context
        if(-not(Test-DatabasePreLifecycleMatch $state.database $immediateBefore)){throw 'Database lifecycle changed before launcher start; ownership refused.'}
        $state.generation+=1;$state.database.generation=$state.generation;$state.database.start_call_utc=[DateTime]::UtcNow.ToString('o');Write-LauncherJsonAtomic $context $context.Startup $state
        & docker start $dbBefore.id *> $null
        if ($LASTEXITCODE -ne 0) { throw 'The existing database container could not be started.' }
        $healthy=$false
        for($attempt=0;$attempt -lt 30;$attempt++){
            $check=Get-DatabaseContainerIdentity $context
            if($check.running -and $check.health -eq 'healthy'){$healthy=$true;break}
            Start-Sleep -Seconds 2
        }
        if(-not $healthy){throw 'The existing database container did not become healthy.'}
        # Docker cannot attest that this command caused the transition.
        $databaseStarted=$false
      } elseif ($dbBefore.health -ne 'healthy') {
        Add-ServiceClassification $state 'database' 'unrelated_ambiguous'
        $state.generation += 1; Write-LauncherJsonAtomic $context $context.Startup $state
        throw 'The pre-existing database service is not healthy; startup was refused.'
      }
      $db=Get-DatabaseContainerIdentity $context
      Assert-DatabaseIdentity $context
      $dbClass='healthy_reused'
      Add-ServiceClassification $state 'database' $dbClass
      $state.database=[ordered]@{id=$db.id;owned_start=$false;start_intent=$false;pre_running=$dbBefore.running;generation=($state.generation+1);pre_started_utc=$dbBefore.started_utc;pre_finished_utc=$dbBefore.finished_utc;pre_restart_count=$dbBefore.restart_count;intent_utc=$null;start_call_utc=$null;post_started_utc=$db.started_utc;post_restart_count=$db.restart_count}
      $state.generation += 1; Write-LauncherJsonAtomic $context $context.Startup $state
    } else {
      if($state.database.start_intent){
        $db=Get-DatabaseContainerIdentity $context
        if($state.database.pre_running -or -not(Test-DatabasePreLifecycleMatch $state.database $db)){throw 'Interrupted database start lifecycle is ambiguous. Evidence was preserved.'}
        if($db.running){throw 'The journaled database became running without attributable launcher completion. It is non-owned and evidence was preserved.'}
        $state.generation+=1;$state.database.generation=$state.generation;$state.database.start_call_utc=[DateTime]::UtcNow.ToString('o');Write-LauncherJsonAtomic $context $context.Startup $state
        & docker start $db.id *> $null;if($LASTEXITCODE -ne 0){throw 'The exact journaled database container could not be started.'}
        $healthy=$false
        for($attempt=0;$attempt -lt 30;$attempt++){$db=Get-DatabaseContainerIdentity $context;if($db.running -and $db.health -eq 'healthy'){$healthy=$true;break};Start-Sleep -Seconds 2}
        if(-not $healthy){throw 'The journaled database container did not become healthy.'}
        Assert-DatabaseIdentity $context
        if(-not(Test-DatabaseStartTransition $state.database $db)){throw 'Recovered database start lifecycle transition is invalid.'}
        $databaseStarted=$false
        Add-ServiceClassification $state 'database' 'healthy_reused'
        $state.generation+=1;$state.database.owned_start=$false;$state.database.start_intent=$false;$state.database.post_started_utc=$db.started_utc;$state.database.post_restart_count=$db.restart_count;$state.database.generation=$state.generation;$state.phase='created'
        Write-LauncherJsonAtomic $context $context.Startup $state
      } else { Assert-DatabaseIdentity $context }
    }

    $apiAlready=@($state.services|Where-Object{$_.role -eq 'api'}).Count -eq 1
    $apiOwners=@(Get-PortOwnerIds 8000); $apiHealthy=Invoke-HttpProbe 'http://127.0.0.1:8000/ready'
    if($apiOwners.Count -gt 0 -and -not $apiHealthy){Add-ServiceClassification $state 'api' 'unrelated_ambiguous';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state;throw 'Port 8000 is occupied by an unrelated or unhealthy service.'}
    if($apiAlready){if(-not $apiHealthy){throw 'Recovered API ownership failed readiness.'}}
    elseif($apiHealthy){if(-not(Test-ReusableServiceIdentity $context 'api')){Add-ServiceClassification $state 'api' 'unrelated_ambiguous';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state;throw 'API responder identity is unrelated or ambiguous.'};Add-ServiceClassification $state 'api' 'healthy_reused';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state}
    else{$api=Start-LauncherProcess $context $state 'api' (Join-Path $PSScriptRoot 'start-api.ps1') 8000;$created+=$api;if(-not(Wait-HttpProbe 'http://127.0.0.1:8000/ready')){throw 'Direct API readiness timed out.'};if(-not(Test-ProcessEvidence $context $api -RequirePort)){throw 'API process ownership could not be verified after readiness.'}}

    $frontAlready=@($state.services|Where-Object{$_.role -eq 'frontend'}).Count -eq 1
    $frontOwners=@(Get-PortOwnerIds 5173); $frontHealthy=(Invoke-HttpProbe 'http://127.0.0.1:5173/') -and (Invoke-HttpProbe 'http://127.0.0.1:5173/api/ready')
    if($frontOwners.Count -gt 0 -and -not $frontHealthy){Add-ServiceClassification $state 'frontend' 'unrelated_ambiguous';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state;throw 'Port 5173 is occupied by an unrelated or unhealthy service.'}
    if($frontAlready){if(-not $frontHealthy){throw 'Recovered frontend ownership failed readiness.'}}
    elseif($frontHealthy){if(-not(Test-ReusableServiceIdentity $context 'frontend')){Add-ServiceClassification $state 'frontend' 'unrelated_ambiguous';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state;throw 'Frontend responder identity is unrelated or ambiguous.'};Add-ServiceClassification $state 'frontend' 'healthy_reused';$state.generation+=1;Write-LauncherJsonAtomic $context $context.Startup $state}
    else{$front=Start-LauncherProcess $context $state 'frontend' (Join-Path $PSScriptRoot 'frontend-dev.ps1') 5173;$created+=$front;if(-not(Wait-HttpProbe 'http://127.0.0.1:5173/') -or -not(Wait-HttpProbe 'http://127.0.0.1:5173/api/ready')){throw 'Proxied frontend readiness timed out.'};if(-not(Test-ProcessEvidence $context $front -RequirePort)){throw 'Frontend process ownership could not be verified after readiness.'}}

    $state.phase='ready';$state.generation+=1;$state.ready_utc=[DateTime]::UtcNow.ToString('o')
    Write-LauncherJsonAtomic $context $context.Manifest $state
    Remove-Item -LiteralPath $context.Startup -Force
    Write-Host 'Second Brain is ready at http://127.0.0.1:5173/.'
    if(-not $NoBrowser){$null=Open-LauncherBrowser}
} catch {
    $rollbackTrees=@();$rollbackJournaled=$true
    foreach($process in @($created)){try{$rollbackTrees+=@(Get-VerifiedProcessTreeEvidence $context $process -CurrentLaunch)}catch{$rollbackJournaled=$false}}
    if($rollbackJournaled -and $state -and $rollbackTrees.Count -gt 0){try{$state.generation+=1;$state.phase='stopping';$state.shutdown=[ordered]@{generation=$state.generation;trees=$rollbackTrees};Write-LauncherJsonAtomic $context $context.Startup $state}catch{$rollbackJournaled=$false}}
    if($rollbackJournaled){foreach($role in @('frontend','api')){foreach($process in @($created|Where-Object{$_.role -eq $role})){try{$tree=@($rollbackTrees|Where-Object{$_.role -eq $role})|Select-Object -First 1;Stop-JournaledProcessTree $context $process $tree}catch{$rollbackJournaled=$false}}}}
    if($databaseStarted -and $state -and $state.database){
        try{$current=Test-DatabaseLifecycleOwnership $context $state.database;if($current.running){Push-Location $context.Repository;try{$env:POSTGRES_PORT='5433';& docker compose --env-file .env.example stop db *> $null}finally{Pop-Location}}}catch{}
    }
    throw
} finally { if($lock){$lock.Dispose()} }
