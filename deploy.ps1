<#
  SIA 社會影響力評估平台 — 一鍵部署腳本（Windows PowerShell 5.1 / PowerShell 7 皆可）

  依序執行：
    1. 讀取 deploy\ipuregreen-sia.env（GitHub / Vercel / Turso 金鑰）
    2. 產生（或沿用）deploy\sia-secrets.env：PHONE_HASH_SECRET、SESSION_SECRET、CRON_SECRET、ADMIN_PASSWORD
    3. npm install + 型別檢查 + 建置測試
    4. Turso：備份所有舊資料表 → 刪除舊資料表 → 建立 sia_ 資料表 + 示範資料
    5. Vercel：寫入環境變數
    6. GitHub：舊程式備份成 legacy-backup-* 分支 → 強制推送新程式到預設分支
    7. Vercel：正式部署並做健康檢查

  用法（在專案資料夾內）：
    .\deploy.cmd                         ← 直接雙擊亦可
    .\deploy.ps1 -RepoName my-repo -VercelProject my-project
    .\deploy.ps1 -SkipDb                 ← 不動資料庫
    .\deploy.ps1 -KeepDemoData:$false    （預設會寫入示範資料）
#>
[CmdletBinding()]
param(
  [string]$RepoName = 'social-impact-assessment',
  [string]$VercelProject = 'social-impact-assessment',
  [string]$EnvFile = '',
  [switch]$SkipDb,
  [switch]$SkipGit,
  [switch]$SkipVercel,
  [switch]$SkipBuild,
  [switch]$Yes
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$ScriptDir = $(if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path })
Set-Location $ScriptDir
if (-not $EnvFile) { $EnvFile = Join-Path $ScriptDir 'deploy\ipuregreen-sia.env' }
$LogFile = Join-Path $ScriptDir ('deploy\deploy-log-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.txt')
try { Start-Transcript -Path $LogFile -Force | Out-Null } catch { }

function Step($t) { Write-Host ''; Write-Host "━━ $t" -ForegroundColor Green }
function Info($t) { Write-Host "   $t" -ForegroundColor Gray }
function Ok($t)   { Write-Host "   ✔ $t" -ForegroundColor Green }
function Warn($t) { Write-Host "   ! $t" -ForegroundColor Yellow }
function Fail($t) { Write-Host "   ✖ $t" -ForegroundColor Red; try { Stop-Transcript | Out-Null } catch { }; exit 1 }

function Read-EnvFile($path) {
  $map = @{}
  if (-not (Test-Path $path)) { return $map }
  foreach ($raw in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
    $line = $raw.Trim([char]0xFEFF).Trim()
    if (-not $line -or $line.StartsWith('#') -or $line.StartsWith('[')) { continue }
    $i = $line.IndexOf('=')
    if ($i -lt 1) { continue }
    $k = $line.Substring(0, $i).Trim().Trim([char]0xFEFF)
    $v = $line.Substring($i + 1).Trim().Trim('"').Trim("'")
    $map[$k] = $v
  }
  return $map
}

function Find-Key($map, $suffix) {
  foreach ($k in $map.Keys) { if ($k -eq $suffix -or $k.EndsWith($suffix)) { return $map[$k] } }
  return $null
}

function New-Secret([int]$bytes = 32) {
  $b = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return ([BitConverter]::ToString($b) -replace '-', '').ToLower()
}

function New-Password {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'.ToCharArray()
  $b = New-Object byte[] 14
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return 'Sia-' + (-join ($b | ForEach-Object { $chars[$_ % $chars.Length] }))
}

function Invoke-Api($method, $url, $token, $body = $null) {
  $headers = @{ Authorization = "Bearer $token"; 'User-Agent' = 'sia-deploy'; Accept = 'application/json' }
  $params = @{ Method = $method; Uri = $url; Headers = $headers; UseBasicParsing = $true }
  if ($null -ne $body) {
    $params.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 10 -Compress))
    $params.ContentType = 'application/json; charset=utf-8'
  }
  try {
    $res = Invoke-WebRequest @params
    $content = $res.Content
    if ($content -is [byte[]]) { $content = [Text.Encoding]::UTF8.GetString($content) }
    if ($content) { return [pscustomobject]@{ Status = [int]$res.StatusCode; Data = ($content | ConvertFrom-Json) } }
    return [pscustomobject]@{ Status = [int]$res.StatusCode; Data = $null }
  } catch {
    $status = 0
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    $msg = $_.ErrorDetails.Message
    return [pscustomobject]@{ Status = $status; Data = $null; Error = $msg }
  }
}

function Exec($file, [string[]]$argList) {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & $file @argList 2>&1 | ForEach-Object { "$_" } | Out-Host
  $code = $LASTEXITCODE; $ErrorActionPreference = $old
  if ($code -ne 0) { Fail "指令失敗：$file $($argList[0]) $($argList[1])" }
}

# 執行外部指令但不因 stderr 輸出而中斷（git 會把進度寫到 stderr）
function Native([scriptblock]$sb) {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & $sb } finally { $ErrorActionPreference = $old }
}

# ───────────────────────── 1. 讀取金鑰 ─────────────────────────
Step '1/7 讀取部署設定'
if (-not (Test-Path $EnvFile)) { Fail "找不到 $EnvFile" }
$cfg = Read-EnvFile $EnvFile
$GITHUB_TOKEN = Find-Key $cfg 'GITHUB_TOKEN'
$VERCEL_TOKEN = Find-Key $cfg 'VERCEL_TOKEN'
$TURSO_URL    = Find-Key $cfg 'TURSO_AUTH_URL'
if (-not $TURSO_URL) { $TURSO_URL = Find-Key $cfg 'TURSO_DATABASE_URL' }
$TURSO_TOKEN  = Find-Key $cfg 'TURSO_AUTH_TOKEN'
Info ("GitHub Token：{0}" -f ($(if ($GITHUB_TOKEN) { '已讀取' } else { '未設定' })))
Info ("Vercel Token：{0}" -f ($(if ($VERCEL_TOKEN) { '已讀取' } else { '未設定' })))
Info ("Turso：{0}" -f ($(if ($TURSO_URL) { $TURSO_URL } else { '未設定' })))
if (-not $TURSO_URL -or -not $TURSO_TOKEN) { Fail 'Turso URL / Token 未設定' }

# ───────────────────────── 2. 系統金鑰 ─────────────────────────
Step '2/7 系統金鑰（deploy\sia-secrets.env）'
$secretFile = Join-Path $ScriptDir 'deploy\sia-secrets.env'
$sec = Read-EnvFile $secretFile
$isNewSecrets = $false
foreach ($k in 'PHONE_HASH_SECRET', 'SESSION_SECRET', 'CRON_SECRET') { if (-not $sec[$k]) { $sec[$k] = New-Secret; $isNewSecrets = $true } }
if (-not $sec['ADMIN_PASSWORD']) { $sec['ADMIN_PASSWORD'] = New-Password; $isNewSecrets = $true }
if ($isNewSecrets) {
  $lines = @('# SIA 系統金鑰（由 deploy.ps1 產生）— 請勿外流；PHONE_HASH_SECRET 上線後不可更換')
  foreach ($k in 'PHONE_HASH_SECRET', 'SESSION_SECRET', 'CRON_SECRET', 'ADMIN_PASSWORD') { $lines += "$k=$($sec[$k])" }
  [IO.File]::WriteAllLines($secretFile, $lines, (New-Object Text.UTF8Encoding($false)))
  Ok '已產生新金鑰並儲存'
} else { Ok '沿用既有金鑰' }

# ───────────────────────── 3. 安裝與建置 ─────────────────────────
Step '3/7 安裝相依套件與建置測試'
foreach ($tool in 'node', 'npm', 'git') { if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { Fail "找不到 $tool，請先安裝（Node.js 18.18 以上、Git）" } }
Info ("Node {0}" -f (Native { node -v }))
Exec 'npm' @('install', '--no-audit', '--no-fund')
if (-not $SkipBuild) {
  Exec 'npm' @('run', 'typecheck')
  $env:NEXT_TELEMETRY_DISABLED = '1'
  Exec 'npm' @('run', 'build')
  Ok '型別檢查與建置成功'
}

# ───────────────────────── 4. 資料庫替換 ─────────────────────────
if (-not $SkipDb) {
  Step '4/7 Turso 資料庫：備份 → 刪除舊資料表 → 建立 sia_ 資料表'
  Warn '此步驟會刪除 Turso 資料庫中所有「舊系統」資料表（會先完整備份到 backup\ 資料夾）'
  if (-not $Yes) {
    $ans = Read-Host '   確定要替換資料庫嗎？請輸入 YES 繼續'
    if ($ans -ne 'YES') { Fail '已取消' }
  }
  $env:TURSO_DATABASE_URL = $TURSO_URL
  $env:TURSO_AUTH_TOKEN = $TURSO_TOKEN
  $env:PHONE_HASH_SECRET = $sec['PHONE_HASH_SECRET']
  Exec 'npm' @('run', 'db:replace')
  Remove-Item Env:TURSO_DATABASE_URL, Env:TURSO_AUTH_TOKEN -ErrorAction SilentlyContinue
  Ok '資料庫已替換為 sia_ 資料表'
} else { Step '4/7 略過資料庫' }

# ───────────────────────── 5. Vercel 專案與環境變數 ─────────────────────────
$vp = $null; $teamQ = ''; $teamId = $null
if (-not $SkipVercel) {
  Step '5/7 Vercel 專案與環境變數'
  if (-not $VERCEL_TOKEN) { Fail 'Vercel Token 未設定' }
  $r = Invoke-Api GET "https://api.vercel.com/v9/projects/$VercelProject" $VERCEL_TOKEN
  if ($r.Status -eq 200) { $vp = $r.Data }
  else {
    $teams = Invoke-Api GET 'https://api.vercel.com/v2/teams' $VERCEL_TOKEN
    if ($teams.Data -and $teams.Data.teams) {
      foreach ($t in $teams.Data.teams) {
        $r = Invoke-Api GET "https://api.vercel.com/v9/projects/$VercelProject`?teamId=$($t.id)" $VERCEL_TOKEN
        if ($r.Status -eq 200) { $vp = $r.Data; $teamId = $t.id; $teamQ = "?teamId=$($t.id)"; Info "團隊：$($t.slug)"; break }
      }
      if (-not $vp -and $teams.Data.teams.Count -gt 0) { $teamId = $teams.Data.teams[0].id; $teamQ = "?teamId=$teamId" }
    }
  }
  if (-not $vp) {
    Info "找不到 Vercel 專案 $VercelProject，將建立新專案"
    $r = Invoke-Api POST "https://api.vercel.com/v10/projects$teamQ" $VERCEL_TOKEN @{ name = $VercelProject; framework = 'nextjs' }
    if ($r.Status -ge 300) { Fail "建立 Vercel 專案失敗：$($r.Error)" }
    $vp = $r.Data
  }
  Ok "Vercel 專案：$($vp.name)（$($vp.id)）"
  if ($vp.framework -ne 'nextjs') {
    $null = Invoke-Api PATCH "https://api.vercel.com/v9/projects/$($vp.id)$teamQ" $VERCEL_TOKEN @{ framework = 'nextjs' }
  }
  $envs = [ordered]@{
    TURSO_DATABASE_URL = $TURSO_URL; TURSO_AUTH_TOKEN = $TURSO_TOKEN
    PHONE_HASH_SECRET = $sec['PHONE_HASH_SECRET']; SESSION_SECRET = $sec['SESSION_SECRET']
    CRON_SECRET = $sec['CRON_SECRET']; ADMIN_PASSWORD = $sec['ADMIN_PASSWORD']; NOTIFY_DRIVER = 'mock'
  }
  # Email 寄信帳號（選用）：deploy\sia-mail.env 的 MAIL_USER、MAIL_APP_PASSWORD
  $mailFile = Join-Path $ScriptDir 'deploy\sia-mail.env'
  if (Test-Path $mailFile) {
    $mail = Read-EnvFile $mailFile
    foreach ($k in 'MAIL_USER', 'MAIL_APP_PASSWORD') { if ($mail[$k]) { $envs[$k] = $mail[$k] } }
    if ($mail['MAIL_USER'] -and $mail['MAIL_APP_PASSWORD']) { Info "Email 寄件帳號：$($mail['MAIL_USER'])" } else { Warn 'deploy\sia-mail.env 缺少 MAIL_USER 或 MAIL_APP_PASSWORD' }
  } else { Info 'Email 寄信：未設定（找不到 deploy\sia-mail.env）' }
  $sep = $(if ($teamQ) { '&' } else { '?' })
  foreach ($k in $envs.Keys) {
    $body = @{ key = $k; value = $envs[$k]; type = 'encrypted'; target = @('production', 'preview') }
    $r = Invoke-Api POST "https://api.vercel.com/v10/projects/$($vp.id)/env$teamQ$($sep)upsert=true" $VERCEL_TOKEN $body
    if ($r.Status -ge 300) { Warn "環境變數 $k 設定失敗：$($r.Error)" } else { Info "環境變數 $k ✔" }
  }
}

# ───────────────────────── 6. GitHub ─────────────────────────
$owner = $null; $branch = 'main'
if (-not $SkipGit) {
  Step '6/7 GitHub：備份舊程式並推送新程式'
  if (-not $GITHUB_TOKEN) { Fail 'GitHub Token 未設定' }
  $me = Invoke-Api GET 'https://api.github.com/user' $GITHUB_TOKEN
  if ($me.Status -ne 200) { Fail "GitHub Token 無效：$($me.Error)" }
  $owner = $me.Data.login
  if ($vp -and $vp.link -and $vp.link.type -eq 'github' -and $vp.link.repo) {
    $owner = $vp.link.org; $RepoName = $vp.link.repo
    Info "依 Vercel 專案連結的儲存庫：$owner/$RepoName"
  }
  $repo = Invoke-Api GET "https://api.github.com/repos/$owner/$RepoName" $GITHUB_TOKEN
  if ($repo.Status -eq 200) {
    $branch = $repo.Data.default_branch
    $ref = Invoke-Api GET "https://api.github.com/repos/$owner/$RepoName/git/ref/heads/$branch" $GITHUB_TOKEN
    if ($ref.Status -eq 200) {
      $bk = 'legacy-backup-' + (Get-Date -Format 'yyyyMMdd-HHmm')
      $r = Invoke-Api POST "https://api.github.com/repos/$owner/$RepoName/git/refs" $GITHUB_TOKEN @{ ref = "refs/heads/$bk"; sha = $ref.Data.object.sha }
      if ($r.Status -lt 300) { Ok "舊程式已備份為分支 $bk" } else { Warn "建立備份分支失敗：$($r.Error)" }
    }
  } else {
    Info "建立 GitHub 私人儲存庫 $owner/$RepoName"
    $r = Invoke-Api POST 'https://api.github.com/user/repos' $GITHUB_TOKEN @{ name = $RepoName; private = $true; description = 'SIA 社會影響力評估平台' }
    if ($r.Status -ge 300) { Fail "建立儲存庫失敗：$($r.Error)" }
  }
  if (-not (Test-Path (Join-Path $ScriptDir '.git'))) { Exec 'git' @('init', '-b', $branch) }
  $mail = Native { git config user.email }
  if (-not $mail) { Native { git config user.email "$owner@users.noreply.github.com"; git config user.name $owner } }
  Native { git checkout -B $branch 2>&1 | Out-Null }
  Exec 'git' @('add', '-A')
  # 組織主檔可能被使用者電腦的全域 gitignore 排除：記錄原因並強制加入
  Native { git check-ignore -v src/data/organization.json 2>&1 | ForEach-Object { "   (check-ignore) $_" } | Out-Host }
  Exec 'git' @('add', '-f', 'src/data')
  Native { git diff --cached --quiet }
  if ($LASTEXITCODE -ne 0) { Exec 'git' @('commit', '-m', "SIA 社會影響力評估平台 v2.0 — 全新架構（sia_ 資料表）") } else { Info '沒有新的變更需要提交' }
  $pushUrl = "https://x-access-token:$GITHUB_TOKEN@github.com/$owner/$RepoName.git"
  Native { git push --force $pushUrl "HEAD:refs/heads/$branch" 2>&1 | ForEach-Object { ("$_" -replace [regex]::Escape($GITHUB_TOKEN), '***') } }
  if ($LASTEXITCODE -ne 0) { Fail 'git push 失敗' }
  Ok "已推送至 https://github.com/$owner/$RepoName（$branch）"
}

# ───────────────────────── 7. Vercel 部署 ─────────────────────────
if (-not $SkipVercel) {
  Step '7/7 Vercel 正式部署'
  $prodUrl = $null
  $linked = $vp.link -and $vp.link.type -eq 'github'
  if (-not $linked -and $owner) {
    $r = Invoke-Api POST "https://api.vercel.com/v9/projects/$($vp.id)/link$teamQ" $VERCEL_TOKEN @{ type = 'github'; repo = "$owner/$RepoName" }
    if ($r.Status -lt 300) { $linked = $true; Ok '已將 Vercel 專案連結 GitHub 儲存庫' } else { Info '未能自動連結 GitHub（可能尚未安裝 Vercel GitHub App），改用 CLI 部署' }
  }
  if ($linked) {
    $repoInfo = Invoke-Api GET "https://api.github.com/repos/$owner/$RepoName" $GITHUB_TOKEN
    $body = @{ name = $vp.name; project = $vp.id; target = 'production'; gitSource = @{ type = 'github'; repoId = "$($repoInfo.Data.id)"; ref = $branch } }
    $d = Invoke-Api POST "https://api.vercel.com/v13/deployments$teamQ" $VERCEL_TOKEN $body
    if ($d.Status -ge 300) { Warn "觸發部署失敗：$($d.Error)，改用 CLI"; $linked = $false }
    else {
      Info "部署中：https://$($d.Data.url)"
      $sep2 = $(if ($teamQ) { '&' } else { '?' })
      for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 8
        $s = Invoke-Api GET "https://api.vercel.com/v13/deployments/$($d.Data.id)$teamQ" $VERCEL_TOKEN
        $state = $s.Data.readyState
        Write-Host "`r   狀態：$state          " -NoNewline
        if ($state -eq 'READY') { Write-Host ''; break }
        if ($state -eq 'ERROR' -or $state -eq 'CANCELED') { Write-Host ''; Fail "Vercel 部署失敗，請至 Vercel 後台查看建置日誌" }
      }
    }
  }
  if (-not $linked) {
    New-Item -ItemType Directory -Force -Path (Join-Path $ScriptDir '.vercel') | Out-Null
    $orgId = $(if ($teamId) { $teamId } else { $vp.accountId })
    @{ orgId = $orgId; projectId = $vp.id } | ConvertTo-Json | Set-Content -Encoding ASCII (Join-Path $ScriptDir '.vercel\project.json')
    Exec 'npx' @('--yes', 'vercel@latest', 'deploy', '--prod', '--yes', '--token', $VERCEL_TOKEN)
  }
  $p = Invoke-Api GET "https://api.vercel.com/v9/projects/$($vp.id)$teamQ" $VERCEL_TOKEN
  $alias = $null
  if ($p.Data.targets -and $p.Data.targets.production -and $p.Data.targets.production.alias) { $alias = @($p.Data.targets.production.alias)[0] }
  if (-not $alias) { $alias = "$($vp.name).vercel.app" }
  $prodUrl = "https://$alias"
  Start-Sleep -Seconds 3
  try {
    $h = Invoke-RestMethod -Uri "$prodUrl/api/v1/health" -UseBasicParsing -TimeoutSec 60
    Ok ("健康檢查通過：資料庫 {0}，sia_events {1} 筆" -f $h.data.db, $h.data.tables.sia_events)
  } catch { Warn "健康檢查未通過，請稍後開啟 $prodUrl/api/v1/health 確認" }
}

Write-Host ''
Write-Host '══════════════════════ 部署完成 ══════════════════════' -ForegroundColor Green
if ($prodUrl) { Write-Host "  網站：$prodUrl" }
if ($owner)   { Write-Host "  GitHub：https://github.com/$owner/$RepoName" }
Write-Host "  後台密碼：$($sec['ADMIN_PASSWORD'])（存於 deploy\sia-secrets.env）"
Write-Host '  分會示範登入：A101 / 260001（正式上線請至「推播與系統設定」隱藏示範帳號）'
Write-Host ''
try { Stop-Transcript | Out-Null } catch { }
