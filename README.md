# 郭志雄物理白板

物理課用的電子白板，取代 BenQ 白板內建的 EZWrite 工具列。可以直接讀寫 EZWrite 的 `.ezwrite` 檔。

- 網址：https://kuohankp-source.github.io/physics-whiteboard/
- 這是**公開 repo**：不可以放學生資料、上課檔案（`.ezwrite`、`.pdf`）或任何金鑰。`.gitignore` 已經擋掉這些副檔名。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 白板本體（canvas 繪製，文件以 .ezwrite 的 XML 結構保存在記憶體） |
| `version.js` | 版本號，**每次推出新版都要改** |
| `sw.js` | Service worker：快取程式主體，沒有網路也能開 |
| `pwa.js` | 更新提示、螢幕不休眠（Wake Lock）、要求保留資料、全螢幕備援按鈕 |
| `manifest.webmanifest` | 安裝成 App 的設定（名稱、全螢幕、橫向、圖示） |
| `icons/` | App 圖示（192、512、maskable 512） |
| `pdfjs/` | pdf.js 3.11.174（匯入 PDF 講義用，放在本地才能離線使用） |

## Phase 1：安裝成 App（PWA）

1. 用白板的 **Chrome** 打開上面的網址。
2. 右上角選單 →「安裝應用程式」或「加到主畫面」。
3. 從桌面圖示開啟，會直接全螢幕、沒有網址列。萬一沒有自動全螢幕，右上角會出現「⛶ 全螢幕」按鈕。

功能：

- **離線**：第一次開過之後，沒有網路也能開啟、書寫、匯入 PDF。
- **更新**：推出新版後，白板畫面上方會出現「有新版本，點此更新」。按下去會先自動暫存，再換成新版。
- **螢幕不休眠**：開著白板時要求螢幕不要自動關閉。
- **資料**：白板內容每 20 秒自動暫存到瀏覽器的 IndexedDB，並要求瀏覽器保留資料。但瀏覽器資料仍可能被清掉，**重要內容請用「選單 → 檔案 → 存檔」存成 .ezwrite**（這就是匯出；「開啟」就是匯入）。

### 推出新版的步驟

1. 修改程式。
2. 把 `version.js` 的版本號加一（例如 `1.2.0` → `1.2.1`）。沒改版本號，白板不會知道有新版。
3. commit、push 到 `main`，GitHub Pages 約 1 分鐘後更新。

### 在電腦上測試

```
cd ..   # repo 的上一層
python3 -m http.server 8000
# 打開 http://localhost:8000/physics-whiteboard/
```

`localhost` 也算安全網址，service worker 和安裝都能測。直接用 `file://` 打開 index.html 也能用，但不能安裝、不能離線。
