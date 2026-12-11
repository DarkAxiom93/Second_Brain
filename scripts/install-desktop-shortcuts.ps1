[CmdletBinding(SupportsShouldProcess=$true)]
param()

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Launcher.Common.psm1') -Force
$context = Get-LauncherContext $PSScriptRoot
$powerShell = (Get-Command powershell.exe -ErrorAction Stop).Source
$desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if(-not $desktop -or -not(Test-Path -LiteralPath $desktop)){throw 'The current user Desktop known folder is unavailable.'}
$desktop=(Get-Item -LiteralPath $desktop -Force -ErrorAction Stop).FullName
$shell=New-Object -ComObject WScript.Shell
function Test-ShortcutIdentity($Shortcut,[string]$Target,[string]$Arguments,[string]$WorkingDirectory){
    return ([string]$Shortcut.TargetPath).Equals($Target,[StringComparison]::OrdinalIgnoreCase) -and
        [string]$Shortcut.Arguments -ceq $Arguments -and
        ([string]$Shortcut.WorkingDirectory).Equals($WorkingDirectory,[StringComparison]::OrdinalIgnoreCase)
}
$entries=@(
    [pscustomobject]@{Name='Second Brain - Start.lnk';Script=(Join-Path $PSScriptRoot 'start-second-brain.ps1')},
    [pscustomobject]@{Name='Second Brain - Stop.lnk';Script=(Join-Path $PSScriptRoot 'stop-second-brain.ps1')}
)

# Validate every destination before the first write so one unrelated target cannot
# cause a partial shortcut installation.
foreach($entry in $entries){
    $entry.Script=(Get-Item -LiteralPath $entry.Script -Force -ErrorAction Stop).FullName
    $entry|Add-Member -NotePropertyName Path -NotePropertyValue (Join-Path $desktop $entry.Name)
    $entry|Add-Member -NotePropertyName Arguments -NotePropertyValue ('-NoLogo -NoProfile -File "'+$entry.Script+'"')
    $entry|Add-Member -NotePropertyName ExistingHash -NotePropertyValue $null
    if(Test-Path -LiteralPath $entry.Path){
        $item=Get-Item -LiteralPath $entry.Path -Force -ErrorAction Stop
        if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw "Refusing to replace unrelated shortcut: $($entry.Name)"}
        $existing=$shell.CreateShortcut($entry.Path)
        if(-not(Test-ShortcutIdentity $existing $powerShell $entry.Arguments $context.Repository)){throw "Refusing to replace unrelated shortcut: $($entry.Name)"}
        $entry.ExistingHash=(Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash
    }
}

foreach($entry in $entries){
    if(-not $PSCmdlet.ShouldProcess($entry.Path,'Create validated per-user shortcut')){continue}
    $temp=Join-Path $desktop ('.second-brain-'+[Guid]::NewGuid().ToString('N')+'.lnk')
    $backup=Join-Path $desktop ('.second-brain-backup-'+[Guid]::NewGuid().ToString('N')+'.lnk')
    $failed=Join-Path $desktop ('.second-brain-failed-'+[Guid]::NewGuid().ToString('N')+'.lnk')
    try{
        $shortcut=$shell.CreateShortcut($temp);$shortcut.TargetPath=$powerShell;$shortcut.Arguments=$entry.Arguments;$shortcut.WorkingDirectory=$context.Repository;$shortcut.Description=$entry.Name;$shortcut.Save()
        $check=$shell.CreateShortcut($temp)
        if(-not(Test-ShortcutIdentity $check $powerShell $entry.Arguments $context.Repository)){throw 'Shortcut validation failed.'}
        if($null -ne $entry.ExistingHash){
            if(-not(Test-Path -LiteralPath $entry.Path) -or (Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash -cne $entry.ExistingHash){throw "Shortcut changed after validation; replacement refused: $($entry.Name)"}
            [IO.File]::Replace($temp,$entry.Path,$backup,$true)
            $published=$shell.CreateShortcut($entry.Path)
            if(-not(Test-ShortcutIdentity $published $powerShell $entry.Arguments $context.Repository)){
                [IO.File]::Replace($backup,$entry.Path,$failed,$true)
                throw 'Published shortcut validation failed; the prior shortcut was restored.'
            }
        } else {
            if(Test-Path -LiteralPath $entry.Path){throw "Shortcut appeared after validation; creation refused: $($entry.Name)"}
            [IO.File]::Move($temp,$entry.Path)
        }
    } finally {
        if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Force}
        if(Test-Path -LiteralPath $backup){Remove-Item -LiteralPath $backup -Force}
        if(Test-Path -LiteralPath $failed){Remove-Item -LiteralPath $failed -Force}
    }
}
if($WhatIfPreference){Write-Host 'Desktop shortcut preview completed; no shortcut was installed.'}
else{Write-Host 'Desktop shortcuts are installed for the current user. Start and Stop remain explicit actions.'}
