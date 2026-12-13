[CmdletBinding()]
param(
    [string]$DemoBaseUrl = "http://127.0.0.1:3002",
    [string]$CrewOpsHealthUrl = "http://127.0.0.1:5000/api/health",
    [string]$ContainerName = "uptime-kuma",
    [switch]$PreflightOnly
)

$ErrorActionPreference = "Stop"
$DemoBaseUrl = $DemoBaseUrl.TrimEnd("/")
$failureInjected = $false
$exitCode = 0

function Write-Pass {
    param([string]$Message)
    Write-Host "PASS: $Message" -ForegroundColor Green
}

function Get-HttpStatusCode {
    param([string]$Uri)

    try {
        $response = Invoke-WebRequest -Uri $Uri -Method Get -UseBasicParsing -TimeoutSec 5
        return [int]$response.StatusCode
    } catch {
        $response = $_.Exception.Response
        if ($null -ne $response -and $null -ne $response.StatusCode) {
            return [int]$response.StatusCode
        }
        throw "GET $Uri failed: $($_.Exception.Message)"
    }
}

function Test-KumaCanReach {
    param(
        [string]$Uri,
        [int]$ExpectedStatus
    )

    $escapedUri = $Uri.Replace("'", "\'")
    $probe = "fetch('$escapedUri').then(response => { console.log('HTTP=' + response.status); process.exitCode = response.status === $ExpectedStatus ? 0 : 1; }).catch(error => { console.error(error.cause && error.cause.code ? error.cause.code : error.name); process.exit(2); })"
    $output = & docker exec $ContainerName node -e $probe 2>&1
    $dockerExitCode = $LASTEXITCODE
    if ($dockerExitCode -ne 0) {
        throw "Uptime Kuma could not GET $Uri ($($output -join ' '))"
    }
    if (($output -join " ") -notmatch "HTTP=$ExpectedStatus") {
        throw "Uptime Kuma returned an unexpected response for $Uri."
    }
}

try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw "Docker CLI was not found. Start Docker Desktop and install the Docker CLI."
    }

    $containerState = & docker inspect --format "{{.State.Running}}" $ContainerName 2>$null
    if ($LASTEXITCODE -ne 0 -or ($containerState -join "").Trim() -ne "true") {
        throw "Uptime Kuma container '$ContainerName' is not running."
    }
    Write-Pass "Uptime Kuma container is running."

    $demoStatus = Get-HttpStatusCode -Uri "$DemoBaseUrl/health"
    if ($demoStatus -eq 503) {
        $failureInjected = $true
        throw "Demo is already unhealthy; the cleanup step will attempt to restore it."
    }
    if ($demoStatus -ne 200) {
        throw "Demo health endpoint returned HTTP $demoStatus; expected HTTP 200."
    }
    Write-Pass "Demo application is healthy from the Windows host."

    $backendStatus = Get-HttpStatusCode -Uri $CrewOpsHealthUrl
    if ($backendStatus -ne 200) {
        throw "CrewOps health endpoint returned HTTP $backendStatus; expected HTTP 200."
    }
    Write-Pass "CrewOps backend health endpoint is reachable from the Windows host."

    $demoUri = [System.Uri]"$DemoBaseUrl/health"
    $demoContainerHost = $demoUri.Host
    if ($demoContainerHost -in @("localhost", "127.0.0.1", "0.0.0.0")) {
        $demoContainerHost = "host.docker.internal"
    }
    $demoContainerUrl = "{0}://{1}:{2}{3}" -f $demoUri.Scheme, $demoContainerHost, $demoUri.Port, $demoUri.PathAndQuery
    Test-KumaCanReach -Uri $demoContainerUrl -ExpectedStatus 200
    Write-Pass "Uptime Kuma can reach the demo health endpoint."

    $crewOpsUri = [System.Uri]$CrewOpsHealthUrl
    $crewOpsContainerUrl = "http://host.docker.internal:$($crewOpsUri.Port)$($crewOpsUri.PathAndQuery)"
    Test-KumaCanReach -Uri $crewOpsContainerUrl -ExpectedStatus 200
    Write-Pass "Uptime Kuma can reach the CrewOps backend health endpoint."

    if ($PreflightOnly) {
        Write-Host "Preflight complete; no failure was simulated."
    } else {
        $failureInjected = $true
        Invoke-RestMethod -Uri "$DemoBaseUrl/simulate-failure" -Method Post -TimeoutSec 5 | Out-Null
        $failedStatus = Get-HttpStatusCode -Uri "$DemoBaseUrl/health"
        if ($failedStatus -ne 503) {
            throw "Failure simulation returned HTTP $failedStatus from /health; expected HTTP 503."
        }
        Write-Pass "Failure simulation changed the real health endpoint to HTTP 503."
        Write-Host "WAITING: In Uptime Kuma, confirm the monitor is DOWN and verify its incident in CrewOps."
        $downConfirmation = Read-Host "Type YES only after both DOWN and the CrewOps incident are visible"
        if ($downConfirmation -cne "YES") {
            throw "DOWN state and incident were not confirmed by the operator."
        }
        Write-Pass "Operator confirmed the real DOWN notification and CrewOps incident."

        Invoke-RestMethod -Uri "$DemoBaseUrl/restore" -Method Post -TimeoutSec 5 | Out-Null
        $restoredStatus = Get-HttpStatusCode -Uri "$DemoBaseUrl/health"
        if ($restoredStatus -ne 200) {
            throw "Restore returned HTTP $restoredStatus from /health; expected HTTP 200."
        }
        $failureInjected = $false
        Write-Pass "Restore changed the real health endpoint back to HTTP 200."
        Write-Host "WAITING: In Uptime Kuma, confirm the monitor is UP and the CrewOps recovery event is visible."
        $upConfirmation = Read-Host "Type YES only after UP and RECOVERY_DETECTED are visible"
        if ($upConfirmation -cne "YES") {
            throw "UP state and recovery event were not confirmed by the operator."
        }
        Write-Pass "Operator confirmed the real UP notification and CrewOps recovery event."
    }
} catch {
    Write-Host "FAIL: $($_.Exception.Message)" -ForegroundColor Red
    $exitCode = 1
} finally {
    if ($failureInjected) {
        try {
            Invoke-RestMethod -Uri "$DemoBaseUrl/restore" -Method Post -TimeoutSec 5 | Out-Null
            $cleanupStatus = Get-HttpStatusCode -Uri "$DemoBaseUrl/health"
            if ($cleanupStatus -ne 200) {
                throw "Health endpoint returned HTTP $cleanupStatus after cleanup."
            }
            Write-Pass "Safety cleanup restored the demo application to healthy."
        } catch {
            Write-Host "FAIL: Safety cleanup could not restore the demo: $($_.Exception.Message)" -ForegroundColor Red
            $exitCode = 1
        }
    }
}

if ($exitCode -ne 0) {
    throw "Monitor flow failed; see the failure details above."
}
