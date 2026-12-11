[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Launcher.Common.psm1') -Force
$context = Get-LauncherContext $PSScriptRoot
$lock = Enter-LauncherLock $context
try {
    if(Test-Path -LiteralPath $context.Startup){throw 'Interrupted startup evidence exists. No shutdown authority was inferred.'}
    $manifest=Read-LauncherJson $context $context.Manifest
    if(-not $manifest){Write-Host 'No launcher-owned services are recorded. Nothing was stopped.';exit 0}
    if(-not(Test-ManifestStopAuthority $context $manifest)){throw 'Launcher ownership is stale or ambiguous. Evidence was preserved and nothing was stopped.'}

    # Complete all authority checks before the first state-changing operation.
    $databaseLifecycle=Assert-DatabaseStopOwnership $context $manifest
    if($manifest.phase -eq 'ready'){
        $trees=@();foreach($process in @($manifest.processes)){$trees+=@(Get-VerifiedProcessTreeEvidence $context $process)}
        $manifest.generation+=1;$manifest.phase='stopping';$manifest.shutdown=[ordered]@{generation=$manifest.generation;trees=$trees}
        Write-LauncherJsonAtomic $context $context.Manifest $manifest
    }

    foreach($role in @('frontend','api')){
        $process=@($manifest.processes|Where-Object{$_.role -eq $role})|Select-Object -First 1
        $tree=@($manifest.shutdown.trees|Where-Object{$_.role -eq $role})|Select-Object -First 1
        if($process){if($null -eq $tree){throw 'Shutdown tree evidence is missing.'};Stop-JournaledProcessTree $context $process $tree}
    }
    if($manifest.database.owned_start -and $databaseLifecycle.running){
        Push-Location $context.Repository
        try{$env:POSTGRES_PORT='5433';& docker compose --env-file .env.example stop db;if($LASTEXITCODE -ne 0){throw 'Database stop failed.'}}
        finally{Pop-Location}
    }
    if($manifest.database.owned_start){$afterDatabase=Test-DatabaseLifecycleOwnership $context $manifest.database -AllowStopped;if($afterDatabase.running){throw 'Owned database lifecycle did not stop; ownership evidence was preserved.'}}
    Remove-OwnedClosedLogs $context $manifest
    Remove-Item -LiteralPath $context.Manifest -Force
    Write-Host 'Verified launcher-owned services were stopped. Reused services and Docker Desktop were left running.'
} finally {$lock.Dispose()}
