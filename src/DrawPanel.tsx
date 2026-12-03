import {useEffect,useRef,useState} from "react";
import {siteFetch} from "./api";
import {displayParticipantName} from "./participant";
type Entrant={id:string;name:string;initials:string;adjectives:string};
type Pair={giver:Entrant;recipient:Entrant};
type DrawingState={participants:Entrant[];result:{id:string;createdAt:string;pairs:Pair[]}|null;rosterChanged:boolean;redrawSupported?:boolean};
export default function DrawPanel({adminKey,supported,refreshVersion=0}:{adminKey:string;supported:boolean;refreshVersion?:number}){
 const [state,setState]=useState<DrawingState|null>(null);
 const [loading,setLoading]=useState(false);const [drawing,setDrawing]=useState(false);const [error,setError]=useState("");
 const request=useRef(0);
 const redrawAttempt=useRef<{id:string;previousDrawId:string}|null>(null);
 async function perform(mode:"load"|"draw"|"redraw"="load"){
  const draw=mode!=="load";
  const version=++request.current;
  if(draw)setDrawing(true);else setLoading(true);
  setError("");
  try{
   const response=await siteFetch(mode==="redraw"?"/api/redraw":"/api/draw",{method:draw?"POST":"GET",headers:{Authorization:`Bearer ${adminKey}`},...(mode==="redraw"?{body:JSON.stringify(redrawAttempt.current)}:{})});
   const data=await response.json() as DrawingState&{error?:string};
   if(!response.ok)throw new Error(data.error||"無法取得抽籤資料。");
   if(version===request.current){setState(data);if(mode==="redraw")redrawAttempt.current=null;}
  }catch(e){if(version===request.current)setError(e instanceof Error?e.message:"無法確認結果，請重新讀取，系統不會自動重抽。");}
  finally{if(version===request.current){setLoading(false);setDrawing(false);}}
 }
 function redraw(){
  if(!state?.result)return;
  if(!redrawAttempt.current||redrawAttempt.current.previousDrawId!==state.result.id){
   if(!window.confirm("確定重新抽籤嗎？會以最新參加名單重新配對，原本結果將不再適用。"))return;
   redrawAttempt.current={id:crypto.randomUUID(),previousDrawId:state.result.id};
  }
  void perform("redraw");
 }
 useEffect(()=>{if(supported)void perform();return()=>{request.current++;};},[supported,adminKey,refreshVersion]);
 const pending=loading||drawing;
 const names=state?.participants.map(p=>displayParticipantName(p.name))??[];
 const repeatedNames=new Set(names).size<names.length;
 return <section className="draw-panel" aria-label="交換禮物抽籤"><h2>交換禮物抽籤</h2><p>抽到誰，就負責準備誰的禮物。每人送一份、收一份，不會抽到自己。</p>
 {!supported?<p className="draw-notice">抽籤功能需要主辦人更新 Google 端程式後啟用；現有填表與回覆不受影響。</p>:<>
 <div className="draw-toolbar"><strong>{state?`已送出線索：${state.participants.length} 位參加者`:"讀取參加名單中⋯"}</strong><button type="button" className="secondary" disabled={pending} onClick={()=>void perform()}>{loading?"讀取中⋯":state?.result?"重新讀取結果":"重新整理名單"}</button></div>
 {state&&!state.result&&<><p className="draw-hint">同一個匿名身分重複填寫只算一次，少於兩人時無法抽籤。</p><details><summary>查看參加名單</summary><ul className="draw-roster">{state.participants.map(p=><li key={p.id}><strong>{displayParticipantName(p.name)}</strong><span>{p.initials} · {p.adjectives}</span></li>)}</ul></details><button type="button" className="primary draw-start" disabled={pending||!!error||state.participants.length<2} onClick={()=>void perform("draw")}>{drawing?"正在抽籤並儲存⋯":"開始抽籤"}</button><p className="draw-hint">結果會儲存，重新整理或重試不會重抽。</p></>}
 {error&&<p className="error" role="alert">{error}</p>}
 {repeatedNames&&<p className="draw-notice">部分匿名名字相同，請搭配各自的禮物線索辨識。</p>}
 {state?.result&&<><p className="draw-saved" role="status">抽籤已完成 · {new Date(state.result.createdAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"})}</p>{state.rosterChanged&&<p className="draw-notice">抽籤完成後，參加名單已有變動；以下保留原本配對，不會自動重抽。</p>}<div className="draw-table-wrap"><table className="draw-table"><thead><tr><th scope="col">準備禮物的人</th><th scope="col">要送給誰</th></tr></thead><tbody>{state.result.pairs.map(pair=><tr key={pair.giver.id}><td><strong>{displayParticipantName(pair.giver.name)}</strong></td><td><strong>{displayParticipantName(pair.recipient.name)}</strong><span className="draw-clue">注音：{pair.recipient.initials}</span><span className="draw-clue">禮物形容詞：{pair.recipient.adjectives}</span></td></tr>)}</tbody></table></div><div className="draw-redraw"><button type="button" className="secondary" disabled={pending||state.participants.length<2||!state.redrawSupported} onClick={redraw}>{drawing?"正在重新抽籤⋯":"重新抽籤"}</button>{!state.redrawSupported&&<p className="draw-hint">重新抽籤需更新 Google 端程式後啟用。</p>}<p className="draw-hint">重抽會採用最新提交名單，並保留歷次結果紀錄。兩人時只有一種配對，重抽仍會相同。</p></div><p className="draw-hint">配對結果僅供主辦人查看。請分別通知送禮者，保留其他人的祕密。</p></>}
 </>}
 </section>;
}
