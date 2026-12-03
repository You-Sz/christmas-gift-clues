import {useState,type FormEvent} from "react";
import {siteFetch} from "./api";
export default function PasswordPanel({adminKey,onChanged}:{adminKey:string;onChanged:()=>void}){
 const [password,setPassword]=useState("");const [repeat,setRepeat]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function change(e:FormEvent){
  e.preventDefault();setError("");
  if(password!==repeat){setError("兩次輸入的新密碼不一樣。");return;}
  if(password.length<8||password.length>128||password!==password.trim()||/[\r\n\t]/.test(password)){setError("請設定 8～128 個字元，前後不要留空格，也不要換行。");return;}
  setBusy(true);
  try{
   const response=await siteFetch("/api/password",{method:"POST",headers:{Authorization:`Bearer ${adminKey}`},body:JSON.stringify({newPassword:password})});
   const data=await response.json() as {error?:string;ok?:boolean};
   if(!response.ok||!data.ok){setError(data.error||"無法確認是否更新成功，請嘗試用新密碼重新登入。");return;}
   setPassword("");setRepeat("");onChanged();
  }catch(e){setError((e instanceof Error?e.message:"無法確認變更結果。")+" 若連線中斷，請先嘗試用新密碼登入確認。");}
  finally{setBusy(false);}
 }
 return <details className="password-panel"><summary>更改管理密碼</summary><p>至少 8 個字元，可用容易記住的文字，不必包含特殊符號。變更後會要求重新登入。</p><form onSubmit={change}><label htmlFor="new-password">新密碼</label><input id="new-password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/><label htmlFor="repeat-password">再輸入一次新密碼</label><input id="repeat-password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)} disabled={busy}/>{error&&<p className="error" role="alert">{error}</p>}<button type="submit" className="secondary" disabled={busy}>{busy?"正在更新密碼⋯":"儲存新密碼"}</button></form></details>;
}
