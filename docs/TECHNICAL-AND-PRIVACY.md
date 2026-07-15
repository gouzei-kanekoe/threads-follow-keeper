# 技術原理與隱私

## 核心承諾

**本擴充功能不會把使用者選擇的 ZIP、其中的 Threads 名單、結算結果或匯出內容上傳到任何 LLM 模型或伺服器。所有解壓、解析、比對、儲存與匯出都在使用者的 Chrome 內完成。**

本專案沒有 OpenAI、Anthropic、Meta LLM 或其他 LLM／AI API，也沒有自有後端、遙測、分析、廣告或雲端同步。

## 簡單版原理

1. 使用者自己從 Meta 帳戶管理中心下載官方 Threads ZIP。
2. 使用者在擴充功能內選擇該 ZIP；檔案只進入目前 Chrome 的記憶體。
3. 擴充功能在本機解壓，找出 followers 與 following 名單。
4. 它把帳號格式統一、移除重複項目，算出誰沒回追、你沒回追及互相追蹤。
5. 最新結果保存在該 Chrome 使用者設定檔的本機儲存空間。
6. 需要備份時，HTML 或 Excel 也由瀏覽器在本機組合，再直接下載到電腦。

```mermaid
flowchart LR
    A["使用者從 Meta 下載官方 ZIP"] --> B["電腦上的 ZIP"]
    B --> C["Chrome File API 讀入記憶體"]
    C --> D["本機 fflate 解壓與解析"]
    D --> E["帳號正規化、去重與集合比對"]
    E --> F["chrome.storage.local"]
    E --> G["本機 HTML／Excel 匯出"]
    D -. "沒有上傳路徑" .-> H["LLM／伺服器"]
```

圖中的虛線代表不存在的資料傳送路徑。

## 技術人員版原理

### 執行環境與權限

擴充功能使用 Chrome Manifest V3，最低 Chrome 111。Manifest 只要求：

- `storage`：保存帳號結算與主題偏好。
- `unlimitedStorage`：避免較大官方名單受一般擴充儲存配額限制。

Manifest 沒有 `host_permissions`、`content_scripts`、background service worker、`activeTab`、`scripting` 或 `debugger`。因此擴充功能沒有權限注入 Threads 頁面，也不能自行讀取瀏覽中的網站內容。

### ZIP 輸入與限制

使用者透過 `<input type="file">` 明確選取 ZIP。程式呼叫 `File.arrayBuffer()` 取得記憶體中的位元組，再以套件內附的 `fflate` `unzipSync` 解壓；不會把 File、Blob 或 ArrayBuffer 傳給遠端 API。

為避免記憶體耗盡：

- ZIP 最大 250 MB。
- 單一 JSON／HTML 項目最大 30 MB。
- 實際解析的相關 JSON／HTML 合計最大 80 MB。

解析器依 Meta 常見路徑、檔名、JSON 根鍵與 Threads 個人檔案 URL 辨識 followers／following；Instagram 關係檔不會被當成 Threads 資料。兩份名單缺少任一份時拒絕建立結算。

### 正規化與集合運算

帳號會移除開頭 `@`、去除前後空白並以不分大小寫的標準鍵去重。顯示名稱及有效 Threads 個人檔案 URL 保留在正規化資料模型內。

令 `F` 為 following（你追蹤的帳號集合），`R` 為 followers（追蹤你的帳號集合）：

- 對方沒回追：`F ∖ R`
- 你沒回追：`R ∖ F`
- 互相追蹤：`F ∩ R`
- 全部追蹤中：`F`
- 全部粉絲：`R`

結果排序後才交給畫面或匯出器。HTML 文字經安全轉義；個人檔案 URL 只接受 `threads.com` 或 `threads.net` 的單一帳號路徑。

### 本機儲存與遷移

資料使用 `chrome.storage.local`，主要鍵為：

- `tfkProfiles`：依 Threads 帳號分開的最新官方結算。
- `tfkActiveProfile`：目前選取帳號。
- `tfkTheme`：介面主題。

v2.0.0 會遷移舊的官方資料格式，並丟棄舊版網頁抓取資料。沒有使用 `chrome.storage.sync`，資料不會透過 Chrome 帳號同步。

### 本機匯出

- HTML 報告由字串模板在瀏覽器內產生，文字先進行 HTML escaping，再以 Blob 下載。
- Excel 匯出器在本機建立 Office Open XML 工作表、樣式與關聯檔，再使用 `fflate` `zipSync` 封裝為 `.xlsx`。

兩者都沒有上傳階段。

## 可核對的無上傳證據

1. Manifest 不含網站主機權限、頁面注入或背景服務。
2. 執行程式碼沒有 `fetch`、`XMLHttpRequest`、`WebSocket`、`EventSource` 或 `navigator.sendBeacon`。
3. 沒有 LLM SDK、分析 SDK、廣告 SDK 或遠端 JavaScript。
4. `fflate` 直接封裝在 Release 中，可離線解壓與產生 Excel。
5. `npm test` 的套件檢查會在發布前再次拒絕上述權限與網路 API。

## 外部連結與安全邊界

擴充功能包含兩類一般超連結：Meta 官方資料下載頁，以及結算名單中的 Threads 個人檔案。只有使用者主動點擊時，Chrome 才會連線到該網站；連結不包含 ZIP、整份名單或結算內容。

本專案的承諾涵蓋擴充功能本身。作業系統、Chrome、其他擴充功能、使用者自行安裝的軟體、外部網站及遭入侵的裝置不在控制範圍。匯出的 HTML／Excel 含個人關係資料，應由使用者自行保管。

## 資料生命週期

- 選取的原始 ZIP：只在匯入期間讀入記憶體；擴充功能不保存整個 ZIP。
- 正規化名單：保存至本機 `chrome.storage.local`，直到被新結算取代、使用者刪除帳號，或移除擴充功能。
- 匯出檔：由 Chrome 下載至使用者指定位置，其後由使用者管理。

## 專案資訊

- 製作者與版權所有者：ゴウセイ
- 本專案由 CODEX (5.6 SOL) 與 CLAUDE (FABLE5) 協作製作
- 原始碼公開、非商用授權
- 非商業用途完全免費、無廣告
- 非 Meta／Threads 官方專案

版本：2.0.0；本文件最後更新：2026-07-15。
