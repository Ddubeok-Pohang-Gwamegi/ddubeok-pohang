$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$projectConfig = Join-Path $projectRoot '.vercel\project.json'
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$deployRoot = Join-Path $tempRoot ('ddubeok-vercel-nogit-' + [guid]::NewGuid().ToString('N'))
$deploySource = Join-Path $deployRoot 'source'

function Invoke-VercelWithRetry {
  param(
    [Parameter(Mandatory = $true)]
    [string[]]$Arguments,
    [Parameter(Mandatory = $true)]
    [string]$Label,
    [int]$MaxAttempts = 3
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    $outputLines = New-Object 'System.Collections.Generic.List[string]'
    $previousErrorActionPreference = $ErrorActionPreference
    try {
      # Windows PowerShell은 정상적인 네이티브 stderr도 NativeCommandError로 감싼다.
      # 출력과 종료코드를 직접 판정하므로 이 호출 동안만 비종료 오류로 받는다.
      $ErrorActionPreference = 'Continue'
      & vercel.cmd @Arguments 2>&1 | ForEach-Object {
        $line = [string]$_
        [void]$outputLines.Add($line)
        Write-Host $line
      }
      $exitCode = $LASTEXITCODE
    }
    finally {
      $ErrorActionPreference = $previousErrorActionPreference
    }
    if ($exitCode -eq 0) {
      return
    }

    $combinedOutput = $outputLines -join "`n"
    $isTransient = $combinedOutput -match '(?i)(not authorized|unexpected error|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|fetch failed)'
    if (-not $isTransient -or $attempt -eq $MaxAttempts) {
      throw "$Label failed (exit code $exitCode)."
    }

    $delaySeconds = 2 * $attempt
    Write-Warning "$Label encountered a temporary Vercel authentication/network error. Retrying in $delaySeconds seconds ($attempt/$MaxAttempts)."
    Start-Sleep -Seconds $delaySeconds
  }
}

if (-not (Test-Path -LiteralPath $projectConfig)) {
  throw 'Vercel project is not linked. Run "vercel link" once, then retry.'
}

try {
  New-Item -ItemType Directory -Path $deploySource | Out-Null

  & robocopy $projectRoot $deploySource /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP `
    /XD .git node_modules dist .vercel .codex-deploy .agents .codex `
    /XF .env '.env.*' '*.local' '*.log'

  if ($LASTEXITCODE -gt 7) {
    throw "Failed to prepare deployment source (robocopy exit code $LASTEXITCODE)."
  }

  $tempVercelDir = Join-Path $deploySource '.vercel'
  New-Item -ItemType Directory -Path $tempVercelDir | Out-Null
  Copy-Item -LiteralPath $projectConfig -Destination (Join-Path $tempVercelDir 'project.json')

  # Prevent Vercel CLI from discovering Git metadata above the temporary folder.
  $env:GIT_CEILING_DIRECTORIES = $tempRoot.TrimEnd('\')

  Push-Location $deploySource
  try {
    # 유효한 토큰이 있어도 첫 요청에서 간헐적으로 Not authorized가 발생할 수 있다.
    # 배포 전에 인증을 확인하고, 실제 오류가 아닌 일시적 인증/네트워크 실패만 재시도한다.
    Invoke-VercelWithRetry -Arguments @('whoami') -Label 'Vercel authentication check'
    Invoke-VercelWithRetry -Arguments @('deploy', '--prod', '--yes', '--logs') -Label 'Vercel deployment'
  }
  finally {
    Pop-Location
  }
}
finally {
  $resolvedDeployRoot = [IO.Path]::GetFullPath($deployRoot)
  $isSafeTempPath = $resolvedDeployRoot.StartsWith(
    $tempRoot,
    [StringComparison]::OrdinalIgnoreCase
  ) -and (Split-Path $resolvedDeployRoot -Leaf).StartsWith('ddubeok-vercel-nogit-')

  if ($isSafeTempPath -and (Test-Path -LiteralPath $resolvedDeployRoot)) {
    $removed = $false
    # Vercel/보안 프로그램이 종료 직후 파일 핸들을 잠시 잡고 있을 수 있다.
    # 일반 삭제를 최대 약 60초 동안 점진적으로 재시도한다.
    $maxCleanupAttempts = 24
    for ($attempt = 1; $attempt -le $maxCleanupAttempts -and -not $removed; $attempt++) {
      try {
        Remove-Item -LiteralPath $resolvedDeployRoot -Recurse -Force -ErrorAction Stop
        $removed = -not (Test-Path -LiteralPath $resolvedDeployRoot)
      }
      catch {
        $removed = $false
      }

      if (-not $removed -and $attempt -lt $maxCleanupAttempts) {
        $delayMilliseconds = [Math]::Min(2000, 200 + ($attempt * 200))
        Start-Sleep -Milliseconds $delayMilliseconds
      }
    }

    if (-not $removed) {
      # 마지막 잠금이 풀린 뒤 정리할 숨은 프로세스를 예약한다. 배포 성공을
      # 불필요한 경고로 오인하지 않도록 정리 실패는 배포 종료코드에 영향을 주지 않는다.
      $cleanupScript = "Start-Sleep -Seconds 10; if (Test-Path -LiteralPath '$resolvedDeployRoot') { Remove-Item -LiteralPath '$resolvedDeployRoot' -Recurse -Force -ErrorAction SilentlyContinue }"
      try {
        Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @(
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          $cleanupScript
        ) | Out-Null
      }
      catch {
        Write-Verbose "Temporary deployment cleanup will be retried on the next run: $resolvedDeployRoot"
      }
    }
  }
}
