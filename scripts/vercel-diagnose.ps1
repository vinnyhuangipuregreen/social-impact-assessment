# 下載最近一次 Vercel 部署的建置日誌與專案設定到 deploy\vercel-diagnose.txt（不含任何金鑰）
$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$envFile = Join-Path $root 'deploy\ipuregreen-sia.env'
$token = $null
foreach ($l in [IO.File]::ReadAllLines($envFile, [Text.Encoding]::UTF8)) { $t = $l.Trim([char]0xFEFF).Trim(); if ($t -match '^VERCEL_TOKEN\s*=\s*(.+)$') { $token = $Matches[1].Trim().Trim('"') } }
$h = @{ Authorization = "Bearer $token" }
$out = Join-Path $root 'deploy\vercel-diagnose.txt'
$lines = New-Object System.Collections.Generic.List[string]
$q = '?slug=ipuregreen'
try {
  $p = Invoke-RestMethod -Uri "https://api.vercel.com/v9/projects/social-impact-assessment$q" -Headers $h
  $lines.Add("framework=$($p.framework) buildCommand=$($p.buildCommand) outputDirectory=$($p.outputDirectory) installCommand=$($p.installCommand) devCommand=$($p.devCommand) rootDirectory=$($p.rootDirectory) nodeVersion=$($p.nodeVersion) link=$($p.link.type)/$($p.link.org)/$($p.link.repo)")
  $d = Invoke-RestMethod -Uri "https://api.vercel.com/v6/deployments?projectId=$($p.id)&limit=4&slug=ipuregreen" -Headers $h
  foreach ($x in $d.deployments) { $lines.Add("deployment $($x.uid) state=$($x.state) target=$($x.target) source=$($x.source) created=$($x.created)") }
  foreach ($x in ($d.deployments | Where-Object { $_.state -eq 'ERROR' } | Select-Object -First 2)) {
    $lines.Add("===== build log $($x.uid) =====")
    $ev = Invoke-RestMethod -Uri "https://api.vercel.com/v3/deployments/$($x.uid)/events?builds=1&direction=forward&limit=-1&slug=ipuregreen" -Headers $h
    foreach ($e in $ev) { if ($e.text) { $lines.Add([string]$e.text) } elseif ($e.payload.text) { $lines.Add([string]$e.payload.text) } }
  }
} catch { $lines.Add("ERROR: $($_.Exception.Message) $($_.ErrorDetails.Message)") }
[IO.File]::WriteAllLines($out, $lines, (New-Object Text.UTF8Encoding($false)))
Write-Host "已寫入 $out"
