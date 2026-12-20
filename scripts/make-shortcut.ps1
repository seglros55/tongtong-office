# 바탕화면에 「통통사무실」 바로가기를 만든다. 더블클릭하면 창이 뜬다.
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) { Write-Host '먼저 npm install 을 실행해 주세요.'; exit 1 }
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) '통통사무실.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = $exe
$s.Arguments = "`"$root`""
$s.WorkingDirectory = $root
$s.Save()
Write-Host "만들었어요: $lnk"
