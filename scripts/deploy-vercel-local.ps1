$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$projectConfig = Join-Path $projectRoot '.vercel\project.json'
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$deployRoot = Join-Path $tempRoot ('ddubeok-vercel-nogit-' + [guid]::NewGuid().ToString('N'))
$deploySource = Join-Path $deployRoot 'source'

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
    & vercel.cmd deploy --prod --yes --logs
    if ($LASTEXITCODE -ne 0) {
      throw "Vercel deployment failed (exit code $LASTEXITCODE)."
    }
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
