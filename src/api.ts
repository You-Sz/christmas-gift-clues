type Configuration = {scriptUrl:string};
let configPromise:Promise<Configuration>|undefined;
function config(){
 return configPromise ??= fetch(`${import.meta.env.BASE_URL}config.json`,{cache:"no-store"}).then(async r=>{
  if(!r.ok)throw new Error("無法載入網站設定，請重新整理。");
  const value=await r.json() as Configuration;
  if(typeof value.scriptUrl!=="string")throw new Error("網站設定無效。");
  return value;
 }).catch(error=>{configPromise=undefined;throw error;});
}
export async function backendConfigured(){const c=await config();return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.scriptUrl);}
export async function siteFetch(path:string,init:RequestInit={}):Promise<Response>{
 const c=await config();
 if(!await backendConfigured())throw new Error("表單尚未開放，請等待主辦人完成設定。");
 const method=init.method??"GET";
 const action=path==="/api/participant"&&method==="POST"?"allocateParticipant":path==="/api/wishes"?(method==="POST"?"submit":"list"):path==="/api/mail"?(method==="POST"?"sendSummary":"mailStatus"):path==="/api/draw"?(method==="POST"?"draw":"drawStatus"):path==="/api/redraw"&&method==="POST"?"redraw":path==="/api/clues/delete"&&method==="POST"?"deleteClue":path==="/api/password"&&method==="POST"?"changePassword":null;
 if(!action)throw new Error("無效的操作。");
 const headers=new Headers(init.headers);
 const adminKey=(headers.get("Authorization")??"").replace(/^Bearer /,"");
 const fields=typeof init.body==="string"?JSON.parse(init.body):{};
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),45000);
 try {
  const response=await fetch(c.scriptUrl,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},credentials:"omit",redirect:"follow",body:JSON.stringify({...fields,action,adminKey}),signal:controller.signal});
  let result:Record<string,unknown>;
  try{result=await response.json() as Record<string,unknown>;}catch{throw new Error("Google 服務尚未正確開放，請聯絡主辦人。");}
  const status=typeof result.httpStatus==="number"?result.httpStatus:response.ok?200:502;
  return new Response(JSON.stringify(result),{status,headers:{"Content-Type":"application/json"}});
 } catch(error){
  if(error instanceof Error && ["AbortError","TypeError"].includes(error.name))throw new Error("無法確認這次操作結果，請檢查連線後重試；重試同一筆操作不會重複儲存、寄送或重抽。");
  throw error;
 }finally{clearTimeout(timer);}
}

export async function participantNamesSupported(){
 const c=await config();if(!await backendConfigured())return false;
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
 try {
  const response=await fetch(c.scriptUrl,{credentials:"omit",redirect:"follow",cache:"no-store",signal:controller.signal});
  if(!response.ok)throw new Error("暫時無法連上儲存服務。");
  const value=await response.json() as {features?:{uniqueParticipantNames?:boolean};ready?:boolean};
  if(typeof value.ready!=="boolean")throw new Error("儲存服務回應異常。");
  return value.ready&&value.features?.uniqueParticipantNames===true;
 }finally{clearTimeout(timer);}
}
