<#
.SYNOPSIS
    Startet den Server fuer Meridian - Antike fest auf http://127.0.0.1:8000.

.DESCRIPTION
    Wechselt immer nach C:\Meridian-Antike, nutzt die Python-Umgebung
    C:\Meridian\.venv\Scripts\python.exe und prueft vor dem Start, ob Port 8000
    bereits belegt ist. Ist der Port belegt, fragt das Skript nach [J]/[N]
    (Standard: abbrechen). Mit -Restart oder -Force wird der belegende Prozess
    ohne Rueckfrage beendet und der Server neu gestartet.

.PARAMETER Restart
    Beendet einen bestehenden Prozess auf Port 8000 ohne Rueckfrage und startet neu.

.PARAMETER Force
    Wie -Restart: beendet einen bestehenden Prozess auf Port 8000 ohne Rueckfrage.

.EXAMPLE
    .\start_meridian.ps1

.EXAMPLE
    .\start_meridian.ps1 -Restart
#>
[CmdletBinding()]
param(
    [switch]$Restart,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$ProjectDir = 'C:\Meridian-Antike'
$PythonPath = 'C:\Meridian\.venv\Scripts\python.exe'
$ListenHost = '127.0.0.1'
$Port = 8000
$ServerUrl = "http://{0}:{1}" -f $ListenHost, $Port
$ForceRestart = $Restart -or $Force

function Get-PortListeners {
    param([int]$LocalPort)
    return @(Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue)
}

function Stop-PortListeners {
    param([int]$LocalPort)
    # uvicorn --reload laeuft auf Windows als Prozesskette:
    # venv-launcher -> uvicorn-Supervisor -> multiprocessing-spawn-Worker.
    # Der Worker erbt das Listen-Socket. Bleibt ein Prozess der Kette uebrig,
    # bleibt der Port belegt. Daher wird die gesamte Kette beendet, tiefste Prozesse zuerst.
    $snapshot = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)
    $byId = @{}
    foreach ($entry in $snapshot) { $byId[[int]$entry.ProcessId] = $entry }

    $seedIds = @(Get-PortListeners -LocalPort $LocalPort | Select-Object -ExpandProperty OwningProcess -Unique)
    $targetIds = New-Object 'System.Collections.Generic.HashSet[int]'

    foreach ($seedId in $seedIds) {
        $current = $byId[[int]$seedId]
        if (-not $current) {
            if ([int]$seedId -gt 0) { [void]$targetIds.Add([int]$seedId) }
            continue
        }
        while ($current) {
            [void]$targetIds.Add([int]$current.ProcessId)
            $parent = $byId[[int]$current.ParentProcessId]
            if ($parent -and $parent.Name -match '^(python|py)(\.exe)?$' -and $parent.CommandLine -match 'uvicorn') {
                $current = $parent
            } else {
                break
            }
        }
    }

    do {
        $added = $false
        foreach ($entry in $snapshot) {
            $entryId = [int]$entry.ProcessId
            if ($targetIds.Contains($entryId)) { continue }
            if ($targetIds.Contains([int]$entry.ParentProcessId) -and $entry.Name -match '^(python|py)(\.exe)?$') {
                [void]$targetIds.Add($entryId)
                $added = $true
            }
        }
    } while ($added)

    $depths = @{}
    foreach ($targetId in $targetIds) {
        $depth = 0
        $cursor = $byId[[int]$targetId]
        while ($cursor -and $byId.ContainsKey([int]$cursor.ParentProcessId)) {
            $depth++
            $cursor = $byId[[int]$cursor.ParentProcessId]
        }
        $depths[[int]$targetId] = $depth
    }

    foreach ($targetId in @($targetIds | Sort-Object { $depths[[int]$_] } -Descending)) {
        $entry = $byId[[int]$targetId]
        $name = if ($entry) { $entry.Name } else { 'unbekannter Prozess' }
        if ($seedIds -contains $targetId) {
            Write-Host ("Beende Prozess PID {0} ({1}) auf Port {2} ..." -f $targetId, $name, $LocalPort) -ForegroundColor Yellow
        } else {
            Write-Host ("Beende zugehoerigen uvicorn-Prozess PID {0} ({1}) ..." -f $targetId, $name) -ForegroundColor Yellow
        }
        Stop-Process -Id $targetId -Force -ErrorAction SilentlyContinue
    }

    $deadline = (Get-Date).AddSeconds(6)
    while (@(Get-PortListeners -LocalPort $LocalPort).Count -gt 0 -and (Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 200
    }
    return (@(Get-PortListeners -LocalPort $LocalPort).Count -eq 0)
}

if (-not (Test-Path -LiteralPath $ProjectDir -PathType Container)) {
    Write-Host ("Fehler: Projektordner '{0}' wurde nicht gefunden." -f $ProjectDir) -ForegroundColor Red
    exit 1
}

if (-not (Test-Path -LiteralPath $PythonPath -PathType Leaf)) {
    Write-Host ("Fehler: Python-Umgebung '{0}' wurde nicht gefunden." -f $PythonPath) -ForegroundColor Red
    Write-Host 'Richte sie ein: py -3.12 -m venv C:\Meridian\.venv und danach C:\Meridian\.venv\Scripts\python.exe -m pip install -r requirements.txt' -ForegroundColor Red
    exit 1
}

Set-Location -LiteralPath $ProjectDir

$listeners = @(Get-PortListeners -LocalPort $Port)
if ($listeners.Count -gt 0) {
    $owners = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
    Write-Host ("Port {0} ist bereits belegt:" -f $Port) -ForegroundColor Yellow
    foreach ($ownerPid in $owners) {
        $process = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
        $name = if ($process) { $process.ProcessName } else { 'unbekannter Prozess, ggf. anderer Benutzer oder beendet' }
        Write-Host ("  PID {0} ({1})" -f $ownerPid, $name) -ForegroundColor Yellow
    }
    if ($ForceRestart) {
        Write-Host 'Neustart ohne Rueckfrage (-Restart/-Force).' -ForegroundColor Yellow
        if (-not (Stop-PortListeners -LocalPort $Port)) {
            Write-Host ("Fehler: Port {0} konnte nicht freigegeben werden." -f $Port) -ForegroundColor Red
            Write-Host 'Moegliche Ursache: Der Prozess laeuft unter einem anderen Benutzer oder ist bereits beendet, haelt den Port aber noch. Prozess mit Administratorrechten beenden oder Rechner neu starten.' -ForegroundColor Red
            exit 1
        }
    } else {
        $answer = Read-Host ("Alten Prozess auf Port {0} beenden und Server neu starten? [J] Ja / [N] Nein (Standard: N)" -f $Port)
        $normalized = if ($null -eq $answer) { '' } else { $answer.Trim().ToLowerInvariant() }
        if ($normalized -notin @('j', 'ja')) {
            Write-Host 'Abgebrochen. Der laufende Server bleibt unveraendert.' -ForegroundColor Yellow
            exit 0
        }
        if (-not (Stop-PortListeners -LocalPort $Port)) {
            Write-Host ("Fehler: Port {0} konnte nicht freigegeben werden." -f $Port) -ForegroundColor Red
            Write-Host 'Moegliche Ursache: Der Prozess laeuft unter einem anderen Benutzer oder ist bereits beendet, haelt den Port aber noch. Prozess mit Administratorrechten beenden oder Rechner neu starten.' -ForegroundColor Red
            exit 1
        }
    }
}

Write-Host ''
Write-Host ("Meridian - Antike startet auf {0}" -f $ServerUrl) -ForegroundColor Green
Write-Host ("Arbeitsverzeichnis: {0}" -f $ProjectDir)
Write-Host ("Python: {0}" -f $PythonPath)
Write-Host 'Bei UI-Aenderungen im Browser Strg+F5 druecken, damit CSS und JS neu geladen werden.'
Write-Host 'Beenden mit Strg+C.'
Write-Host ''

& $PythonPath -m uvicorn app:app --host $ListenHost --port $Port --reload
exit $LASTEXITCODE
