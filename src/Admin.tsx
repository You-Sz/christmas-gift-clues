import PasswordPanel from "./PasswordPanel";
import DrawPanel from "./DrawPanel";
import { displayParticipantName } from "./participant";
import { siteFetch } from "./api";
import { FormEvent, useState, useEffect, useRef } from "react";
type Wish={id:string;name?:string;initials:string;adjectives:string;createdAt:string};
type MailState={configured:boolean;recipient:string;job:{id:string;status:string;createdAt?:string;sentAt?:string}|null};
const mailText:Record<string,string>={pending:"等待寄送。",sending:"正在寄送總表⋯",sent:"已交給郵件伺服器，請查看收件匣（也請留意垃圾郵件）。",failed:"寄送失敗，請檢查寄件設定後再試。",unknown:"寄送結果不確定，請先確認收件匣，再決定是否重新寄送。"};
export default function Admin(){const [key,setKey]=useState("");const [rows,setRows]=useState<Wish[]|null>(null);const [error,setError]=useState("");const [busy,setBusy]=useState(false);
const [drawSupported,setDrawSupported]=useState(false);
const [managementSupported,setManagementSupported]=useState(false);const [deletingId,setDeletingId]=useState<string|null>(null);const [rosterVersion,setRosterVersion]=useState(0);const [notice,setNotice]=useState("");
const [mail,setMail]=useState<MailState|null>(null);const [mailBusy,setMailBusy]=useState(false);const [mailError,setMailError]=useState("");const sendId=useRef("");
useEffect(()=>{
 if(!rows || mailBusy)return;
 let active=true;let timer:ReturnType<typeof setTimeout>|undefined;
 async function refresh(){
  if(document.hidden){timer=setTimeout(refresh,5000);return;}
  try{
   const r=await siteFetch("/api/mail",{headers:{Authorization:`Bearer ${key}`},cache:"no-store"});
   const d=await r.json() as MailState&{error?:string};
   if(!r.ok)throw new Error(d.error);
   if(active){
    setMail(d);setMailError("");
    if(d.job&&["pending","sending"].includes(d.job.status))timer=setTimeout(refresh,5000);
   }
  }catch{if(active)setMailError("無法讀取寄送狀態，請稍後重新整理回覆。");}
 }
 void refresh();
 return()=>{active=false;if(timer)clearTimeout(timer);};
},[rows,key,mailBusy]);
async function sendSummary(){if(mail?.job?.id===sendId.current&&["sent","failed","unknown"].includes(mail.job.status))sendId.current="";setMailBusy(true);setMailError("");if(!sendId.current)sendId.current=crypto.randomUUID();try{const r=await siteFetch("/api/mail",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({id:sendId.current})});const d=await r.json() as {error?:string;recipient:string;job:MailState["job"]};if(!r.ok)throw new Error(d.error);setMail(m=>({...m!,job:d.job}));}catch(e){setMailError(e instanceof Error?e.message:"無法確認寄送狀態，請稍後重試。");}finally{setMailBusy(false);}}
async function load(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await siteFetch("/api/wishes",{headers:{Authorization:`Bearer ${key}`},cache:"no-store"});const d=await r.json() as {error?:string;clues:Wish[];features?:{drawing?:boolean;adminManagement?:boolean}};if(!r.ok){setRows(null);throw new Error(d.error);}setRows(d.clues);setRosterVersion(v=>v+1);setDrawSupported(d.features?.drawing===true);setManagementSupported(d.features?.adminManagement===true);}catch(e){setError(e instanceof Error?e.message:"讀取失敗");}finally{setBusy(false);}}
async function deleteClue(row:Wish){
 if(!window.confirm(`確定刪除「${displayParticipantName(row.name)}」這筆線索嗎？刪除後無法復原；已儲存的抽籤結果不會自動重抽。`))return;
 setDeletingId(row.id);setError("");setNotice("");
 try{
  const response=await siteFetch("/api/clues/delete",{method:"POST",headers:{Authorization:`Bearer ${key}`},body:JSON.stringify({id:row.id})});
  const data=await response.json() as {error?:string;clues:Wish[];deleted?:boolean};
  if(!response.ok)throw new Error(data.error||"刪除失敗，請稍後再試。");
  setRows(data.clues);setRosterVersion(v=>v+1);setNotice(data.deleted?"線索已刪除，回覆清單與試算表已同步。":"這筆線索已被刪除或更新，已重新載入最新清單。");
 }catch(e){setError(e instanceof Error?e.message:"無法確認刪除結果，請重新整理回覆。");}
 finally{setDeletingId(null);}
}
function passwordChanged(){setRows(null);setKey("");setMail(null);setMailError("");setError("");setDrawSupported(false);setManagementSupported(false);sendId.current="";setNotice("管理密碼已更新，請用新密碼重新登入。");window.scrollTo({top:0,behavior:"smooth"});}

function download(){if(!rows)return;const cell=(v:string)=>'"'+(/^[\s]*[=+@\-]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';const csv="\uFEFF"+[["回覆代碼","名字","禮物開頭的注音","形容詞","提交時間（UTC）"],...rows.map(r=>[r.id,displayParticipantName(r.name),r.initials,r.adjectives,r.createdAt])].map(r=>r.map(cell).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="christmas-gift-clues.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
return <main className="admin"><a className="back" href="./">回到線索表單</a><section className="form-card"><span className="eyebrow">FOR THE HOST</span><h1>主辦人的收信箱</h1><p className="card-desc">輸入管理密碼，查看匿名線索。</p><form onSubmit={load}><label htmlFor="key">管理密碼</label><input id="key" type="password" required value={key} autoComplete="current-password" onChange={e=>{setKey(e.target.value);setRows(null);setMail(null);setMailError("");sendId.current="";}}/><button className="primary" disabled={busy}>{busy?"讀取中⋯":rows?"重新整理回覆":"查看回覆"}</button></form>{notice&&<p className="admin-notice" role="status">{notice}</p>}{error&&<p className="error" role="alert">{error}</p>}{rows&&<><div className="admin-toolbar"><strong>共 {rows.length} 份線索</strong><button className="secondary" onClick={download} disabled={!rows.length}>匯出 CSV</button><button className="secondary" onClick={()=>{setRows(null);setKey("");setMail(null);setMailError("");sendId.current="";}}>登出</button></div>{managementSupported?<PasswordPanel adminKey={key} onChanged={passwordChanged}/>:<p className="draw-notice">刪除線索與更改密碼需要更新 Google 端程式後啟用。</p>}<DrawPanel adminKey={key} supported={drawSupported} refreshVersion={rosterVersion}/><section className="mail-panel" aria-label="寄送總表"><h2>寄送回覆總表</h2><p>收件人：<strong>weiyousz0328@gmail.com</strong></p><p>將按下寄送時的全部回覆整理成表格，一次寄出。</p>{mail&&!mail.configured&&<p className="mail-warning">尚未完成 Google 寄信授權，目前不會寄出郵件。</p>}<button className="secondary" onClick={sendSummary} disabled={!mail?.configured || mailBusy || !rows.length || !!(mail?.job&&["pending","sending"].includes(mail.job.status))}>{mailBusy?"正在建立總表⋯":"寄送總表"}</button>{mail?.job&&<p role="status">{mailText[mail.job.status]??mail.job.status}</p>}{mailError&&<p className="error" role="alert">{mailError}</p>}</section>{rows.length===5000&&<p>目前顯示最新 5,000 份回覆。</p>}{rows.length===0?<p className="empty">還沒有收到線索。把表單連結分享給大家吧。</p>:rows.map((r,i)=><article className="wish-row" key={r.id}><span className="time">匿名線索 · {new Date(r.createdAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"})}</span><h2>{displayParticipantName(r.name)}</h2><p><strong>注音：</strong>{r.initials}</p><p><strong>形容詞：</strong>{r.adjectives}</p><button type="button" className="secondary delete-clue" disabled={!managementSupported||deletingId!==null} onClick={()=>void deleteClue(r)}>{deletingId===r.id?"正在刪除⋯":"刪除此筆線索"}</button></article>)}</>}</section></main>}
