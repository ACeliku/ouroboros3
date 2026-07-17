$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$omp = Join-Path $env:LOCALAPPDATA 'omp\omp.exe'
if (-not (Test-Path -LiteralPath $omp)) {
  throw "OMP v16.4.6 is not installed at $omp"
}

$version = (& $omp --version | Out-String).Trim()
if ($version -notmatch '(?:^|[/v])16\.4\.6$') {
  throw "Expected OMP v16.4.6, observed: $version"
}

if ($env:OPENAI_API_KEY) {
  Write-Warning 'OPENAI_API_KEY is set. Remove it to avoid selecting API-key billing instead of Codex subscription OAuth.'
}

Set-Location -LiteralPath $projectRoot
& $omp `
  --cwd $projectRoot `
  --config (Join-Path $projectRoot '.omp\config.yml') `
  --extension (Join-Path $projectRoot '.omp\extensions\delegation-gate.ts') `
  --model 'openai-codex/gpt-5.6-sol' `
  --thinking medium `
  --models 'openai-codex/gpt-5.6-sol,openai-codex/gpt-5.6-luna,openai-codex/gpt-5.6-terra' `
  --tools 'task,ask' `
  --no-session
exit $LASTEXITCODE
