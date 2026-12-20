# SIA 社會影響力評估平台 v2.0

綠色公益基金會 · T0→T1→T2→T3 四階段影響力追蹤 · SROI 即時計算 · Mock-First（零阻塞）

## 快速開始（本機）

```bash
npm install
npm run dev          # http://localhost:3000，首次開啟自動建立 sia_ 資料表並寫入示範資料
```

| 入口 | 網址 | 示範帳號 |
|---|---|---|
| 前台首頁 | `/` | — |
| 影響力公開儀表板 | `/impact` | — |
| 分會籌備專區 | `/branch` | `A101` 士林第一分會 / `260001`（示範已開通：A101、A108、F111、G111、O101、O110，驗證碼依序 260001～260006） |
| 問卷填寫 | `/survey/EV-LIVE01/T1` | 任意 09 開頭手機 |
| 管理後台 | `/admin` | 未設定 `ADMIN_PASSWORD` 時為 `sia-admin-2026` |

## 一鍵部署（GitHub + Vercel + Turso）

在 Windows 專案資料夾內雙擊 **`deploy.cmd`**（或 `.\deploy.ps1`）。腳本會讀取 `deploy\ipuregreen-sia.env`，並依序執行：

1. 產生系統金鑰 `deploy\sia-secrets.env`（後台密碼、手機雜湊金鑰等；**PHONE_HASH_SECRET 上線後請勿更換**）
2. `npm install` → 型別檢查 → 建置測試
3. **Turso**：把所有舊資料表完整備份到 `backup\db-時間\*.json` → 刪除舊資料表 → 建立 `sia_` 資料表 + 示範資料（需輸入 `YES` 確認）
4. **Vercel**：寫入環境變數
5. **GitHub**：舊程式先備份成 `legacy-backup-日期` 分支 → 強制推送新程式
6. **Vercel**：正式部署 → 健康檢查 `/api/v1/health`

常用參數：`-RepoName`、`-VercelProject`（預設皆為 `social-impact-assessment`）、`-SkipDb`、`-SkipGit`、`-SkipVercel`、`-Yes`。

## 專案目錄結構

```
├─ deploy.ps1 / deploy.cmd        一鍵部署
├─ scripts/db-setup.ts            資料庫建置／重置／替換（npm run db:setup | db:reset | db:replace）
├─ vercel.json                    Vercel Cron：每日 09:00（台北）發送到期推播
├─ public/sia-logo.png            Logo（sia-mark.png 為裁切圖示；載入失敗自動顯示內建 SVG）
└─ src/
   ├─ middleware.ts               /admin、/branch、/api/v1/admin、/api/v1/branch 權限保護
   ├─ adapters/                   ── 可替換的外部介面層
   │  ├─ db.ts                    libSQL（Turso／本機 SQLite），日後換 PostgreSQL 只改這層
   │  └─ notification/            推播驅動：mock｜webhook｜line（Flex Message）
   ├─ services/                   ── 業務邏輯層（不依賴 UI）
   │  ├─ bootstrap.ts             自動建表 + Seed Data
   │  ├─ events.ts / survey.ts    活動、時間鎖、填答、身分串聯
   │  ├─ analytics.ts / export.ts Dashboard 彙總、CSV／Excel 匯出
   │  ├─ notifications.ts         排程建立、到期發送
   │  └─ templates.ts / branches.ts / settings.ts
   ├─ lib/                        ── 純函式（前後端共用）
   │  ├─ schema.ts                sia_ 資料表 DDL
   │  ├─ sroi.ts                  SROI 計算引擎（參數頁即時預覽共用）
   │  ├─ scoring.ts / timelock.ts 題組、驗證、向度分數；T0~T3 解鎖窗口
   │  ├─ security.ts / session.ts HMAC 手機雜湊、scrypt 驗證碼、簽章 Session
   │  └─ default-template.ts      2026 標準公益版題庫、SROI 預設參數
   ├─ components/                 UI 元件、Recharts 圖表、Logo
   └─ app/
      ├─ (site)/                  首頁、/impact、/branch（登入、申請活動、QR 海報）
      ├─ survey/[eventId]/[stage] 大字級一步一題問卷（可切換分段式）
      ├─ admin/                   Dashboard、活動、模板、分會、SROI 參數、推播與設定
      └─ api/v1/                  REST API
```

## 分會組織（organization.csv）

- 組織主檔來源：`src/data/organization.json`（由 `doc/organization.csv` 轉換，共 71 個督導區、575 個分會），格式為 **[督導區][分會代碼][分會名稱]**，並保留督導區核對狀態、原始歧異區別、培訓表不同名稱、補入依據、資料來源與督導區參考連結。
- 後台「組織架構管理」（`/admin/organization`）：依督導區瀏覽、搜尋、篩選待核實（公開紀錄／推定／有歧異）、編輯分會資訊、新增分會與督導區、督導區更名、**CSV 匯入（先預覽檢查，再以分會代碼新增或更新，不刪除）與匯出**。
- 後台「分會帳號與聯絡人」（`/admin/branches`）：核發／重設登入驗證碼、會長交接、停用。未核發驗證碼的分會無法登入。
- 前台：分會登入輸入代碼即時顯示分會名稱與督導區；問卷「我是佛光人」改為督導區 → 分會下拉選單；影響力儀表板新增督導區參與概況。
- 既有資料庫升級（v2 → v3）為**非破壞性**：只新增欄位與分會資料，舊的示範分會改為停用，所有填答與活動紀錄保留。

## 資料表（全部以 `sia_` 開頭）

| 資料表 | 用途 |
|---|---|
| `sia_regions` | 督導區 |
| `sia_branches` | 分會代碼、名稱、所屬督導區、核對狀態、培訓表名稱、資料來源、現任聯絡人（遮罩）、驗證碼雜湊 |
| `sia_branch_contacts` | 聯絡人交接歷史 |
| `sia_templates` | 問卷模板（JSON Schema） |
| `sia_events` | 活動（含建立當下凍結的模板快照） |
| `sia_participants` | 參加者：`phone_hash`（HMAC）唯一識別、`phone_masked`、佛光人欄位、LINE ID |
| `sia_responses` | 填答（event × participant × stage 唯一），含向度分數 |
| `sia_notifications` | T1~T3 推播排程與發送日誌 |
| `sia_parameters` | SROI 參數 |
| `sia_settings` | 系統設定（推播通道、LINE 金鑰、時間鎖模式…） |
| `sia_audit_logs` | 稽核日誌 |

## 相較原規格的強化

- **手機雜湊改用 HMAC-SHA256 + 伺服器金鑰**：手機號碼只有 1 億組，單純 SHA-256 可被暴力反推。
- **模板快照**：活動建立時凍結題組，模板改版不會破壞進行中活動的 T0~T3 比較。
- **後續階段自動沿用 T0 身分**（一般／幹部），避免題組錯配。
- **回收率只計入已開放階段**，避免未解鎖的 T2/T3 拉低平均。
- **SROI 引擎前後端共用**：參數頁即時預覽「儲存前／後」差異，並標示「預估（僅 T1）」與「確認（T2/T3）」。
- **填答後自動取消該階段推播**、Vercel Cron 每日自動發送、LINE Webhook 簽章驗證。
- 分會驗證碼 scrypt 雜湊、可重設；登入限流；安全標頭；稽核日誌；QR 僅允許站內問卷路徑。
- 展示模式（解除時間鎖）一鍵切換，方便簡報。

## 環境變數

見 `.env.example`。未設定 `TURSO_DATABASE_URL` 時自動使用本機 SQLite（`data/sia-local.db`）。
