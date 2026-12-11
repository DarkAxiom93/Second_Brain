[CmdletBinding()]
param(
    [ValidateSet("Quick", "Full")][string]$Mode = "Full",
    [switch]$SkipDatabase
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$python = Join-Path $repoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) { throw "Project Python was not found." }
. (Join-Path $PSScriptRoot "Invoke-IsolatedProcess.ps1")

$quickDatabaseTestNode = "tests/test_diagnostics_script.py::test_healthy_test_database_execution_and_optional_json"
$pytestTempPrefix = "second-brain-pytest-"
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd("\", "/")
$pytestRunId = [System.Guid]::NewGuid().ToString("N")
$pytestBaseTemp = Join-Path $tempRoot ($pytestTempPrefix + $pytestRunId)
$pytestBaseTemp = [System.IO.Path]::GetFullPath($pytestBaseTemp)
$pytestEvidence = Join-Path $tempRoot ("second-brain-full-pytest-" + $pytestRunId + ".log")
$isolatedManifest = Join-Path $tempRoot ("second-brain-isolated-" + $pytestRunId + ".json")
$isolatedHelper = Join-Path $PSScriptRoot "isolated_test_db.py"
$expectedTempPrefix = $tempRoot + [System.IO.Path]::DirectorySeparatorChar

function Assert-PytestTempPathSafe {
    param([string]$Candidate)
    $resolvedCandidate = [System.IO.Path]::GetFullPath($Candidate)
    $leaf = Split-Path -Leaf $resolvedCandidate
    if (-not [System.IO.Path]::IsPathRooted($resolvedCandidate) -or
        -not $resolvedCandidate.StartsWith($expectedTempPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or
        -not $leaf.StartsWith($pytestTempPrefix, [System.StringComparison]::Ordinal) -or
        $resolvedCandidate -eq $tempRoot -or
        $resolvedCandidate -eq [System.IO.Path]::GetFullPath($repoRoot) -or
        $resolvedCandidate -ne $pytestBaseTemp -or
        $leaf -ne ($pytestTempPrefix + $pytestRunId)) {
        throw "Refusing unsafe pytest temporary-directory operation."
    }
}

Assert-PytestTempPathSafe $pytestBaseTemp
try {
    $null = New-Item -ItemType Directory -Path $pytestBaseTemp -ErrorAction Stop
} catch {
    throw "Unable to prepare the isolated pytest temporary directory."
}
Write-Host "Pytest base temp: $pytestBaseTemp"

function Invoke-Stage {
    param([string]$Name, [string[]]$Arguments)
    Write-Host "==> $Name"
    $result = Invoke-IsolatedProcess -FilePath $python -ArgumentList $Arguments -WorkingDirectory $repoRoot
    Write-ProcessResult $result
    if ($result.ExitCode -ne 0) { throw "$Name failed with exit code $($result.ExitCode)." }
}

function Invoke-IsolatedDatabase {
    param([string]$Action)
    $result = Invoke-IsolatedProcess -FilePath $python -ArgumentList @($isolatedHelper, $Action, $isolatedManifest) -WorkingDirectory $repoRoot
    if ($result.ExitCode -ne 0) {
        Write-ProcessResult $result
        throw "Isolated test PostgreSQL $Action failed. Evidence: $isolatedManifest"
    }
    return $result.StandardOutput.Trim()
}

$verificationFailure = $null
$isolatedStarted = $false
Push-Location $repoRoot
try {
    if ($SkipDatabase) {
        Write-Warning "PostgreSQL verification was not performed. This is insufficient for final checkpoint approval."
    } elseif ($Mode -eq "Full") {
        $null = Invoke-IsolatedDatabase "start"
        $isolatedStarted = $true
        $env:CP127_ISOLATED_MANIFEST = $isolatedManifest
        $isolatedUrl = Invoke-IsolatedDatabase "url"
        $env:DATABASE_URL = $isolatedUrl
        $env:TEST_DATABASE_URL = $isolatedUrl
        $databaseResult = Invoke-IsolatedProcess -FilePath "powershell.exe" -ArgumentList @(
            "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
            "-File", (Join-Path $PSScriptRoot "verify-databases.ps1")
        ) -WorkingDirectory $repoRoot
        Write-ProcessResult $databaseResult
        if ($databaseResult.ExitCode -ne 0) { throw "Database verification failed with exit code $($databaseResult.ExitCode)." }
        Invoke-Stage "isolated test migrations" @("-m", "alembic", "upgrade", "head")
    }

    Invoke-Stage "pip check" @("-m", "pip", "check")
    Invoke-Stage "Ruff lint" @("-m", "ruff", "check", ".")
    Invoke-Stage "Ruff format check" @("-m", "ruff", "format", "--check", ".")
    Invoke-Stage "mypy" @("-m", "mypy", "app")

    if ($Mode -eq "Full") {
        if ($SkipDatabase) { throw "Full mode cannot run database tests with -SkipDatabase. Use Quick for documentation preflight." }
        $null = Invoke-IsolatedDatabase "verify"
        Write-Host "==> complete pytest suite"
        $pytestResult = Invoke-IsolatedProcess -FilePath $python -ArgumentList @("-m", "pytest", "--basetemp=$pytestBaseTemp") -WorkingDirectory $repoRoot
        $runIdentity = Get-Content -LiteralPath $isolatedManifest -Raw | ConvertFrom-Json
        $pytestOutput = $pytestResult.StandardOutput + [Environment]::NewLine + $pytestResult.StandardError
        $pytestOutput = $pytestOutput.Replace($runIdentity.password, "[REDACTED]")
        $pytestOutput = [regex]::Replace($pytestOutput, 'postgresql(?:\+psycopg)?://[^\s''"]+', '[REDACTED_URL]')
        if ($pytestOutput.Contains($runIdentity.password) -or (Test-Path -LiteralPath $pytestEvidence)) {
            throw "Refusing unsafe pytest evidence publication."
        }
        [System.IO.File]::WriteAllText($pytestEvidence, $pytestOutput, [System.Text.Encoding]::UTF8)
        Write-Host "Complete sanitized pytest evidence: $pytestEvidence"
        $pytestSummary = $pytestOutput -split '[\r\n]+' | Where-Object { $_ -match '^\s*[0-9,]+ (passed|failed)' } | Select-Object -Last 1
        if ($pytestSummary) { Write-Host $pytestSummary }
        if ($pytestResult.ExitCode -ne 0) { throw "pytest failed with exit code $($pytestResult.ExitCode)." }
        if ($pytestOutput -match "\b[1-9][0-9]* skipped\b") { throw "pytest reported skipped tests; Full verification requires zero skips." }
        Invoke-Stage "Alembic current" @("-m", "alembic", "current")
        Invoke-Stage "Alembic heads" @("-m", "alembic", "heads")
        Invoke-Stage "Alembic check" @("-m", "alembic", "check")

        Write-Host "==> frontend verification"
        $frontendResult = Invoke-IsolatedProcess -FilePath "powershell.exe" -ArgumentList @(
            "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
            "-File", (Join-Path $PSScriptRoot "verify-frontend.ps1")
        ) -WorkingDirectory $repoRoot
        Write-ProcessResult $frontendResult
        if ($frontendResult.ExitCode -ne 0) {
            throw "Frontend verification failed with exit code $($frontendResult.ExitCode)."
        }
    } else {
        Write-Host "==> Quick tests (tests root only; integration and migration lifecycle excluded)"
        $quickTests = @(Get-ChildItem -LiteralPath (Join-Path $repoRoot "tests") -File -Filter "test_*.py" | ForEach-Object { $_.FullName })
        if ($quickTests.Count -eq 0) { throw "No reliable Quick test selection was found." }
        $quickArguments = @("-m", "pytest", "--basetemp=$pytestBaseTemp", "--deselect=$quickDatabaseTestNode") + $quickTests
        $quickResult = Invoke-IsolatedProcess -FilePath $python -ArgumentList $quickArguments -WorkingDirectory $repoRoot
        Write-ProcessResult $quickResult
        if ($quickResult.ExitCode -ne 0) { throw "Quick tests failed with exit code $($quickResult.ExitCode)." }
    }

    Write-Host "==> git diff --check"
    $gitResult = Invoke-IsolatedProcess -FilePath "git.exe" -ArgumentList @("diff", "--check") -WorkingDirectory $repoRoot
    Write-ProcessResult $gitResult
    if ($gitResult.ExitCode -ne 0) { throw "git diff --check failed with exit code $($gitResult.ExitCode)." }
    Write-Host "$Mode verification completed successfully."
} catch {
    $verificationFailure = $_
} finally {
    Pop-Location
    if ($isolatedStarted) {
        try {
            $cleanupResult = Invoke-IsolatedProcess -FilePath $python -ArgumentList @($isolatedHelper, "cleanup", $isolatedManifest) -WorkingDirectory $repoRoot
            Write-ProcessResult $cleanupResult
            if ($cleanupResult.ExitCode -ne 0) { throw "Isolated test PostgreSQL cleanup refused; evidence retained at $isolatedManifest" }
        } catch {
            if ($null -eq $verificationFailure) { $verificationFailure = $_ }
            else { Write-Warning "Verification failed and exact isolated PostgreSQL cleanup also failed; evidence retained." }
        }
    }
    Remove-Item Env:CP127_ISOLATED_MANIFEST -ErrorAction SilentlyContinue
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
    Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
    try {
        Assert-PytestTempPathSafe $pytestBaseTemp
        if (Test-Path -LiteralPath $pytestBaseTemp) {
            Remove-Item -LiteralPath $pytestBaseTemp -Recurse -Force -ErrorAction Stop
        }
    } catch {
        if ($null -eq $verificationFailure) {
            $verificationFailure = $_
        } else {
            Write-Warning "Verification failed and exact pytest temporary-directory cleanup also failed."
        }
    }
}

if ($null -ne $verificationFailure) {
    throw $verificationFailure
}
