# 啟用 Google 儲存與寄送總表

只需由主辦人做一次。全程使用 **weiyousz0328@gmail.com** 登入。

## 1. 建立程式

1. 開啟 [Google Apps Script](https://script.google.com/home/start)，點「新增專案」。
2. 專案名稱可填「聖誕交換禮物」。
3. 開啟本專案的 [Code.gs](google-apps-script/Code.gs)，點程式碼區右上角的複製按鈕。
4. 回到 Google，把預設的 `Code.gs` 內容全部刪掉，貼上剛複製的完整程式，儲存。

不要在程式裡填入 Gmail 密碼、應用程式密碼或原本的網站管理密碼。

## 2. 執行首次設定

1. 在上方函式選單選 `setup`，點「執行」。
2. Google 會要求授權。選擇上述 Gmail，依畫面授權這個你自己建立的專案使用試算表與寄信功能。
3. 執行成功後，下方「執行記錄」會顯示一個私人試算表連結。開啟該連結。
4. 試算表的「主辦人設定」分頁會顯示 **網站管理密碼**，之後登入公開網站的主辦人入口要用這個密碼。

這份試算表請保持私人，不要設定成知道連結的人都能查看。`setup` 不會寄出測試信；重複執行也不會清除已收集回覆。

## 3. 部署 Google 程式

1. 回到 Apps Script，右上角選「部署」→「新增部署作業」。
2. 在類型旁的齒輪圖示選「網路應用程式」。
3. 執行身分選 **我（weiyousz0328@gmail.com）**。
4. 存取權選 **所有人／任何人，包含未登入 Google 的人**。若只選「具有 Google 帳戶的使用者」，就不能匿名填表。
5. 點「部署」，複製「網路應用程式」網址。它的結尾應該是 `/exec`，不是 `/dev`。

**可以把 `/exec` 網址交給 Codex，讓它接回網站。不要貼管理密碼或驗證碼。**

## 4. 將網址接回 GitHub 網站

若自行操作：

1. 開啟 GitHub 儲存庫的 Settings → Secrets and variables → Actions → Variables。
2. 建立 Repository variable，名稱填 `GOOGLE_SCRIPT_URL`，值填剛複製的完整 `/exec` 網址。
3. 到 Actions → Deploy GitHub Pages → Run workflow，選 `main` 並執行。
4. 部署完成後重新整理公開網站，「尚未開放」的訊息會消失。

第一次使用建議送一筆明確標記為測試的回覆，在私人試算表確認有收到，再用新產生的管理密碼登入主辦人頁面。按「寄送總表」才會寄信；一般填表送出不會寄信。

Google 官方文件：[部署網路應用程式](https://developers.google.com/apps-script/guides/web)、[MailApp 寄信](https://developers.google.com/apps-script/reference/mail/mail-app)。

## 已經部署過：更新功能（名字、主辦人抽籤等）

1. 複製最新版 [Code.gs](google-apps-script/Code.gs)，覆蓋原 Apps Script 專案的 `Code.gs` 並儲存。
2. 右上角「部署」→「管理部署作業」→ 鉛筆圖示。
3. 「版本」選「新增版本」，再按「部署」。不要建立另一個部署。
4. 重新整理公開表單即可，`/exec` 網址不變，不用重新設定 GitHub。

不用重新執行 setup、不會換管理密碼或清除舊回覆。新回覆會自動在試算表 F 欄記錄隨機名字。

更新主辦人抽籤功能時同樣依上述四步即可，不必重跑 setup。第一次在主辦人頁面按「開始抽籤」時會建立私人抽籤分頁並固定結果；請先確認所有人都已送出線索。
