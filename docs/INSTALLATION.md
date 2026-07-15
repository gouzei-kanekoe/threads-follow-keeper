# 安裝、更新與移除

Threads Follow Keeper v2.0.0 支援 Chrome 111 或以上版本。擴充功能目前沒有在 Chrome Web Store 上架，需要從 GitHub Release 手動載入。

## 一般使用者安裝

1. 開啟本專案的 [GitHub Releases](../../../releases/latest)。
2. 在最新版本的 **Assets** 下載 `threads-follow-keeper-v2.0.0.zip`。
3. 將 ZIP 解壓到一個固定、之後不會隨意移動的位置，例如「文件」內的 `threads-follow-keeper`。
4. 確認該資料夾內直接看得到 `manifest.json`、`popup.html`、`dashboard.html` 與 `icons` 資料夾。
5. 在 Chrome 網址列輸入 `chrome://extensions`。
6. 開啟右上角「開發人員模式」。
7. 按「載入未封裝項目」。
8. 選擇步驟 3 解壓出的 `threads-follow-keeper` 資料夾。
9. 確認清單出現「Threads 名單備份與互追結算」；可按圖釘把它固定在工具列。

如果 Chrome 顯示「找不到資訊清單」或「Manifest file is missing」，代表選錯資料夾。請選擇**直接包含 `manifest.json`** 的那一層。

## 驗證下載檔案

Release 同時提供 `.sha256` 校驗檔。Windows PowerShell 可執行：

```powershell
Get-FileHash .\threads-follow-keeper-v2.0.0.zip -Algorithm SHA256
Get-Content .\threads-follow-keeper-v2.0.0.zip.sha256
```

兩處顯示的 64 位十六進位數字必須完全相同。不同時不要安裝，請重新從本專案的 GitHub Release 下載。

## 更新版本

手動載入的擴充功能不會自動更新。為了讓 Chrome 沿用同一個擴充功能位置：

1. 如有重要名單，先從結算頁匯出 HTML 或 Excel 備份。
2. 下載並解壓新版 ZIP。
3. 用新版內容取代原本固定位置中 `threads-follow-keeper` 資料夾的內容；不要改變資料夾路徑。
4. 回到 `chrome://extensions`，在本擴充功能卡片按「重新載入」。
5. 開啟擴充功能，確認版本與上次結算資料。

本機資料由 Chrome 管理。使用同一個 Chrome 使用者設定檔與同一個擴充功能路徑通常可保留資料，但更新前仍建議先匯出備份。

## 移除

1. 開啟 `chrome://extensions`。
2. 在本擴充功能卡片按「移除」。
3. 確認移除後，可自行刪除硬碟上的 `threads-follow-keeper` 資料夾。

移除擴充功能會一併清除它在該 Chrome 使用者設定檔內的 `chrome.storage.local` 資料。已匯出的 HTML／Excel 不會被刪除。

## 常見安裝問題

- **Chrome 阻擋 ZIP：** 先完整解壓，不能直接選擇 ZIP。
- **按鈕灰色或無法載入：** 確認 Chrome 111+，並在擴充功能頁查看是否有錯誤訊息。
- **重新開機後顯示停用提醒：** 這是 Chrome 對開發人員模式擴充功能的提示，並不表示資料被上傳。
- **換電腦或換 Chrome 使用者後沒有資料：** 本擴充功能不使用雲端同步；請在新環境重新匯入 Meta 官方 ZIP。

## 開發者安裝

需要 Node.js 18 或以上版本：

```powershell
git clone https://github.com/gouzei-kanekoe/threads-follow-keeper.git
cd threads-follow-keeper
npm ci
npm test
npm run build
```

在 `chrome://extensions` 載入專案的 `dist` 資料夾。要建立正式 ZIP 與校驗檔，執行 `npm run package`。
