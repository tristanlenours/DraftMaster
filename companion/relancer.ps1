# Ferme Lumen proprement s'il tourne, puis le rouvre. Lancé par « Relancer Lumen.bat ».
$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:17436'

function Send-Lumen($body) {
  Invoke-RestMethod "$url/api" -Method Post -Body $body -ContentType 'application/json' -Headers @{ Origin = $url; 'X-Lumen' = 'local' } -TimeoutSec 5
}
# Seulement les programmes de ce dossier : rien d'autre n'est jamais arrêté.
function Get-LumenProcess {
  Get-CimInstance Win32_Process -Filter "Name like 'python%'" | Where-Object {
    $_.CommandLine -and ($_.CommandLine.Contains("$PSScriptRoot\bureau.py") -or $_.CommandLine.Contains("$PSScriptRoot\ruban.py"))
  }
}

try { $live = Send-Lumen '{"op":"live"}' } catch { $live = $null }
if ($live -and $live.mode -eq 'match') {
  $answer = Read-Host 'Une partie est en cours. Relancer quand même ? (o/n)'
  if ($answer -notmatch '^o') { exit 0 }
}
if (Get-LumenProcess) {
  Write-Host 'Fermeture de Lumen...'
  try { $null = Send-Lumen '{"op":"window","action":"exit"}' } catch { }
  $end = (Get-Date).AddSeconds(15)
  while ((Get-LumenProcess) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 500 }
  # Lumen bloqué : on l'arrête.
  Get-LumenProcess | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

$link = Join-Path $PSScriptRoot 'Lumen.lnk'
if (-not (Test-Path $link)) { $null = & (Join-Path $PSScriptRoot 'creer-raccourcis.ps1') }
Write-Host 'Ouverture de Lumen...'
Start-Process $link
$end = (Get-Date).AddSeconds(40)
while ((Get-Date) -lt $end) {
  Start-Sleep -Milliseconds 500
  try { $null = Send-Lumen '{"op":"version"}'; Write-Host 'Lumen est prêt.'; Start-Sleep -Seconds 2; exit 0 } catch { }
}
Write-Host 'Lumen ne répond pas. Redémarre le PC si le problème continue, ou envoie le contenu de studio.log.'
exit 1
