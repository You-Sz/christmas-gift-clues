# 聖誕交換禮物：匿名禮物線索

公開網址：https://you-sz.github.io/christmas-gift-clues/

每位填表者會取得隨機名字（例如「暖暖小鹿・8F3A21BC」），同一瀏覽器會記住這個名字。填寫「禮物開頭的注音」與自由格式形容詞後，名字會一起記錄。主辦人可登入查看回覆、匯出 CSV，或按「寄送總表」，將全部回覆整理成表格寄到 `weiyousz0328@gmail.com`。

- GitHub Pages：網頁，不包含密碼或回覆。
- Google Apps Script＋私人 Google 試算表：儲存回覆、驗證管理密碼與寄信。
- 手機可以開啟公開網址，不需要電腦保持開機。
- 名字記在該瀏覽器的 localStorage；換裝置、無痕模式或清除資料會產生新身分。
- 瀏覽器禁止儲存時仍可使用暫時名字，但無法保證下次保留。
- 形容詞不限制數量、分隔方式或是否重複，內容原樣保留。

**Google 尚未設定前，頁面會顯示尚未開放，送出按鈕停用。**

## 首次啟用

請依 [Google 設定步驟](GOOGLE_SETUP.md) 操作。Google 端必須由 `weiyousz0328@gmail.com` 本人登入並授權。這個版本不使用 SMTP 或 Gmail 應用程式密碼。

部署完 Google 網路應用程式後，把 `/exec` 網址設為此 GitHub 儲存庫的 Actions variable `GOOGLE_SCRIPT_URL`，再執行 `Deploy GitHub Pages` workflow。這個網址是公開服務入口，不是管理密碼。

管理密碼會產生在新建私人試算表的「主辦人設定」分頁。這與原本本機版本的管理密碼不同。不要將試算表公開分享。

## 開發與驗證

```sh
npm ci
npm test
npm run build
npm run dev
```

本機開發會使用 `/christmas-gift-clues/` 路徑。可在未提交的本機變更中將 Google 網址填入 `public/config.json`；正式部署以 Actions variable 為準。

已驗證 TypeScript、正式建置、匿名提交與重送防重複、管理權限、自由文字保留、HTML／試算表公式跳脫、固定收件人、寄信冪等與不確定結果不自動重寄。Google 真實寫入與寄信需完成本人授權後另行驗證。

Google 寄信與執行額度依 Google 帳號而定。寄送成功表示 Google 寄信服務接受要求，請再確認收件匣及垃圾郵件。較大的總表會改成完整 HTML 表格附件，不截斷回覆。

本機版本與雲端版本資料分開，不會自動上傳本機既有回覆。回覆只儲存代碼、匿名身分代碼、隨機名字、注音、形容詞和時間；網頁與儲存服務可能保留必要連線紀錄。

## 更新既有 Google 部署

新增名字功能需要將新版 `google-apps-script/Code.gs` 貼回原 Apps Script 專案，儲存後選「部署 → 管理部署作業 → 鉛筆編輯 → 版本選新增版本 → 部署」。網址不變，不必重跑 setup，不會更換管理密碼或清除既有資料。

新版後端會在「禮物線索」試算表自動加上 F 欄「名字」，保留原本隱藏的 E 欄原始資料。舊回覆在網頁與寄信總表會顯示「未分配（舊回覆）」。

網頁會檢查後端是否支援名字紀錄；後端未更新前會停用送出，避免回覆漏記名字。
