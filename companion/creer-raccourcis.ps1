# Recrée les raccourcis de Lumen pour ce dossier. À relancer si le dossier change de place.
$ErrorActionPreference = 'Stop'
$python = Get-ChildItem "$env:APPDATA\uv\python\cpython-3.11*\pythonw.exe", "$env:LOCALAPPDATA\Programs\Python\Python311\pythonw.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $python) { throw 'Python 3.11 introuvable.' }
$shell = New-Object -ComObject WScript.Shell
$links = [ordered]@{
  'Lumen'                = 'bureau.py', ''
  'Lumen Direct'         = 'Lumen.pyw', ''
  'Lumen Entrainement'   = 'atelier.py', ''
  'Lumen Ladder'         = 'classement.py', ''
  'Lumen Azorius Direct' = 'atelier.py', '--coach'
}
foreach ($name in $links.Keys) {
  $file, $option = $links[$name]
  $link = $shell.CreateShortcut((Join-Path $PSScriptRoot "$name.lnk"))
  $link.TargetPath = $python.FullName
  $link.Arguments = ('"{0}" {1}' -f (Join-Path $PSScriptRoot $file), $option).Trim()
  $link.WorkingDirectory = $PSScriptRoot
  $link.Save()
  Write-Output "$name.lnk"
}
