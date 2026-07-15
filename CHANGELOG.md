# 版本變更紀錄

## v2.0.0 — 2026-07-15

### 主要變更

- 改為只讀取 Meta 官方 Threads ZIP，移除容易受 Threads 改版與限流影響的網頁動態抓取。
- 移除 `activeTab`、`scripting`、content scripts 與背景服務，只保留本機儲存權限。
- 新增官方資料下載教學、ZIP 匯入、帳號／日期／筆數確認及結果四步驟流程。
- 支援 Meta JSON、HTML 與 ZIP 常見關係資料結構，排除 Instagram 名單並修復部分顯示名稱編碼。
- 提供對方沒回追、你沒回追、互相追蹤、全部追蹤中及全部粉絲五種分類。
- 新增多帳號本機結算、白色／深灰／Windows 95／PTT／DISP BBS 四套主題。
- 新增離線 HTML 與 Excel `.xlsx` 匯出。
- 加入 ZIP 與解壓內容安全上限、HTML 安全轉義、舊資料遷移及完整自動測試。

### 隱私

- ZIP、名單、結算與匯出全程在本機 Chrome 處理。
- 沒有 LLM／AI API、後端上傳、遙測、分析、廣告或雲端同步。

### 授權與製作

- 採用 PolyForm Noncommercial License 1.0.0。
- 製作者與版權所有者：ゴウセイ。
- 本專案由 CODEX (5.6 SOL) 與 CLAUDE (FABLE5) 協作製作。
- 非商業用途完全免費、無廣告。
