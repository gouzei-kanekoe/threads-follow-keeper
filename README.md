# Threads 名單備份與互追結算

只讀取 Meta 官方 Threads 資料 ZIP、完全在本機完成比對的 Chrome Manifest V3 擴充功能。

**100% 本機處理 · 不上傳檔案 · 不連接任何 LLM · 完全免費 · 無廣告**

## 下載與安裝

前往 [GitHub Releases](../../releases/latest) 下載 `threads-follow-keeper-v2.0.0.zip`，解壓後依照[安裝指南](docs/INSTALLATION.md)載入 Chrome。最低版本為 Chrome 111。

> 目前採手動安裝，不在 Chrome Web Store 上架。Chrome 會將手動載入的擴充功能標示為「未封裝」。

## v2.0.0 功能

- 官方 ZIP 單一路徑：不注入 Threads 頁面、不讀取頁面內容，也不要求 `activeTab` 或 `scripting` 權限。
- 四步驟流程：官方下載教學 → 選擇 ZIP → 確認帳號與筆數 → 查看結算。
- 五種名單：對方沒回追、你沒回追、互相追蹤、全部追蹤中、全部粉絲。
- 多帳號：不同 Threads 帳號的最新結算分開保存在本機。
- 四套主題：白色、深灰、Windows 95、PTT／DISP BBS。
- 離線匯出：產生可搜尋的單一 HTML，或包含摘要與五份工作表的 Excel `.xlsx`。
- 安全上限：ZIP 250 MB、單一可讀項目 30 MB、相關 JSON／HTML 合計 80 MB。

## 隱私承諾

本擴充功能把 ZIP 讀入瀏覽器記憶體，使用隨附的 `fflate` 在本機解壓、解析與比較，結果只寫入 `chrome.storage.local`。HTML 與 Excel 也在本機生成。

擴充功能沒有後端、LLM／AI API、遙測、分析、廣告、host permissions、content scripts、背景服務、`fetch`、XHR、WebSocket 或雲端同步。**匯入的 ZIP、Threads 名單與匯出內容不會由本擴充功能上傳至 OpenAI、Anthropic、Meta LLM、其他 LLM 或任何伺服器。**

使用者主動點擊 Meta 官方下載頁或 Threads 個人檔案連結時，瀏覽器會正常開啟外部網站；擴充功能不會把 ZIP 或名單附帶傳送。完整證據與限制請閱讀[技術原理與隱私](docs/TECHNICAL-AND-PRIVACY.md)。

## 文件

- [安裝、更新與移除](docs/INSTALLATION.md)
- [完整使用教學](docs/USER-GUIDE.md)
- [技術原理與隱私：簡單版及技術人員版](docs/TECHNICAL-AND-PRIVACY.md)
- [版本變更紀錄](CHANGELOG.md)
- [版權與非商用授權說明](COPYRIGHT.md)
- [第三方授權](THIRD-PARTY-NOTICES.md)

## 開發與驗證

```powershell
npm ci
npm test
npm run package
```

- `npm test`：建置後執行資料模型、Meta ZIP／JSON／HTML 解析、HTML 安全轉義、Excel 匯出及套件權限檢查。
- `npm run package`：產生 `release/threads-follow-keeper-v2.0.0.zip` 及 SHA-256 校驗檔。
- 開發時可在 `chrome://extensions` 載入建置後的 `dist` 資料夾。

## 製作、費用與授權

- 製作者與版權所有者：**ゴウセイ**
- 本專案由 **CODEX (5.6 SOL)** 與 **CLAUDE (FABLE5)** 協作製作
- 使用方式：原始碼公開、非商用授權、非商業用途完全免費、無廣告
- 授權： [PolyForm Noncommercial License 1.0.0](LICENSE)

未經ゴウセイ書面許可，商業用途不在授權範圍。這不是 OSI 定義的開源授權；詳細條款以 `LICENSE` 英文原文為準。

## 免責聲明

本專案不是 Meta 或 Threads 的官方產品，亦未獲其贊助或認可。Threads、Meta 及相關標誌屬其各自權利人所有。
