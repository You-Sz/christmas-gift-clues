import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';
const source=fs.readFileSync(new URL('../google-apps-script/Code.gs',import.meta.url),'utf8');
const key='test-admin-only';
function harness(){
 const sheets=new Map();
 function sheet(name,headers){
  const data=headers?[headers]:[];
  const s={data,deleteRow:row=>data.splice(row-1,1),setFrozenRows(){},getLastRow:()=>data.length,appendRow:row=>data.push([...row]),getRange:(r,c,n=1,m=1)=>({getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>data[r-1+i]?.[c-1+j]??'')),setValue:v=>{data[r-1][c-1]=v;},setValues:values=>{values.forEach((row,i)=>{data[r-1+i]??=[];row.forEach((v,j)=>{data[r-1+i][c-1+j]=v;});});}})};
  sheets.set(name,s);return s;
 }
 sheet('禮物線索',['id','initials','adjectives','time','raw']);sheet('寄信紀錄',['id','status','created','sent','count']);
 const messages=[];const logs=[];let fail=false;let quota=100;
 const propertyValues={SPREADSHEET_ID:"private-sheet",ADMIN_KEY_HASH:crypto.createHash("sha256").update(key).digest("hex")};
 const ctx={console:{log:s=>logs.push(s),error:s=>logs.push(s)},PropertiesService:{getScriptProperties:()=>({getProperty:n=>propertyValues[n],setProperty:(n,v)=>{propertyValues[n]=v;}})},SpreadsheetApp:{openById:()=>({getSheetByName:n=>sheets.get(n),insertSheet:n=>sheet(n,null)}),flush:()=>{}},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],formatDate:d=>d.toISOString(),newBlob:s=>({getBytes:()=>Buffer.from(s)})},MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:m=>{messages.push(m);if(fail)throw new Error('simulated uncertain outcome');}},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {ctx,sheets,messages,logs,post:b=>ctx.doPost({postData:{contents:JSON.stringify(b)}}),fail:()=>{fail=true;},noQuota:()=>{quota=0;}};
}
const response={participantId:'abc12345-2222-4444-8888-123456789abc',name:'頭上長香菇的吉伊卡哇・ABC12345',id:'cc15e2d5-e482-49c3-8abc-a84b713218bb',initials:'ㄇ ㄎ ㄅ',adjectives:'柔軟',action:'submit',website:''};
const mailId='c31bc2f0-2222-4444-8888-867a658cf252';
test('anonymous submission, raw free-form text, deduplication, protected listing',()=>{
 const h=harness();const input={...response,adjectives:'=1+1\n柔軟 溫暖，溫暖'};
 assert.equal(h.post(input).httpStatus,200);assert.equal(h.post(input).httpStatus,200);
 assert.equal(h.sheets.get('禮物線索').data.length,2);
 assert.ok(h.sheets.get('禮物線索').data[1][2].startsWith("'="));
 assert.equal(h.post({action:'list'}).httpStatus,401);
 const rows=h.post({action:'list',adminKey:key}).clues;assert.equal(rows.length,1);assert.equal(rows[0].adjectives,input.adjectives);assert.equal(rows[0].name,input.name);
 assert.equal(h.sheets.get('禮物線索').data[0][5],'名字');assert.equal(h.sheets.get('禮物線索').data[1][5],input.name);
 assert.equal(h.post({...response,initials:'禮物名稱'}).httpStatus,400);
 assert.equal(h.post({...response,adjectives:'  '}).httpStatus,400);
});
test('manual full table, fixed recipient, HTML escaping and send deduplication',()=>{
 const h=harness();h.post({...response,adjectives:'<script>bad</script>\n自由填寫'});
 assert.equal(h.messages.length,0);
 assert.equal(h.post({action:'sendSummary',id:mailId}).httpStatus,401);
 const body={action:'sendSummary',id:mailId,adminKey:key,to:'attacker@example.com'};
 assert.equal(h.post(body).job.status,'sent');assert.equal(h.post(body).job.status,'sent');assert.equal(h.messages.length,1);
 assert.equal(h.messages[0].to,'weiyousz0328@gmail.com');assert.ok(h.messages[0].htmlBody.includes(response.name));assert.match(h.messages[0].htmlBody,/<table/);assert.match(h.messages[0].htmlBody,/&lt;script&gt;/);assert.doesNotMatch(h.messages[0].htmlBody,/<script>/);
 assert.equal(h.post({action:'mailStatus',adminKey:key}).job.status,'sent');
});
test('uncertain send is never automatically replayed, quota denial sends nothing',()=>{
 const h=harness();h.post(response);h.fail();
 const b={action:'sendSummary',id:mailId,adminKey:key};
 assert.equal(h.post(b).job.status,'unknown');assert.equal(h.post(b).job.status,'unknown');assert.equal(h.messages.length,1);
 const q=harness();q.post(response);q.noQuota();assert.equal(q.post(b).httpStatus,400);assert.equal(q.messages.length,0);
});
test('malformed and oversized requests are rejected without leaking settings',()=>{
 const h=harness();assert.equal(h.ctx.doPost({postData:{contents:'{oops'}}).httpStatus,400);
 assert.equal(h.ctx.doPost({postData:{contents:'a'.repeat(16001)}}).httpStatus,400);
 assert.equal(h.post({action:'unknown'}).httpStatus,400);
 assert.ok(!JSON.stringify(h.ctx.doGet()).includes('private-sheet'));
});

test('name remains stable across submissions and historical rows remain readable',()=>{
 const h=harness();h.post(response);
 const later={...response,id:'bff23456-2222-4444-8888-123456789abc',name:'開心小兔・ABC12345'};
 assert.equal(h.post(later).httpStatus,200);
 const rows=h.post({action:'list',adminKey:key}).clues;assert.equal(rows.length,1);assert.equal(rows[0].name,response.name);
 assert.equal(h.post({...response,id:'cff23456-2222-4444-8888-123456789abc',name:'<script>'}).httpStatus,400);
 assert.equal(h.post({...response,participantId:undefined,name:undefined}).httpStatus,400);
 const legacy={id:'old-response',initials:'ㄇ',adjectives:'舊資料',createdAt:'2026-12-01T00:00:00Z'};
 h.sheets.get('禮物線索').appendRow([legacy.id,legacy.initials,legacy.adjectives,'',JSON.stringify(legacy)]);
 assert.equal(h.post({action:'list',adminKey:key}).clues.length,2);
 assert.equal(h.post({action:'sendSummary',id:mailId,adminKey:key}).job.status,'sent');
 assert.ok(h.messages[0].htmlBody.includes('未分配（舊回覆）'));
});

function addEntrant(h,index,overrides={}){
 const prefix=index.toString(16).padStart(8,'0');
 const participantId=prefix+'-1111-4111-8111-111111111111';
 const row={...response,id:crypto.randomUUID(),participantId,name:'宿醉的栗子饅頭・'+prefix.toUpperCase(),...overrides};
 const saved=h.post(row);assert.equal(saved.httpStatus,200);return {...row,name:saved.participant.name};
}
test('only the host may inspect or start drawings; fewer than two entrants is rejected',()=>{
 const h=harness();
 for(const action of ['drawStatus','draw','redraw']){
  assert.equal(h.post({action}).httpStatus,401);
  assert.equal(h.post({action,adminKey:'wrong'}).httpStatus,401);
 }
 assert.equal(h.post({action:'draw',adminKey:key}).httpStatus,400);
 addEntrant(h,1);assert.equal(h.post({action:'draw',adminKey:key}).httpStatus,400);
 assert.equal(h.sheets.has('交換禮物抽籤'),false);
});
test('drawing includes submitted identities once, uses their latest clues and preserves its saved result',()=>{
 const h=harness();const one=addEntrant(h,1);addEntrant(h,2);addEntrant(h,3);
 addEntrant(h,1,{adjectives:'最新線索'});
 const legacy={id:'legacy',initials:'ㄇ',adjectives:'舊回覆',createdAt:'2026-12-01T00:00:00Z'};
 h.sheets.get('禮物線索').appendRow([legacy.id,legacy.initials,legacy.adjectives,'',JSON.stringify(legacy)]);
 const before=h.post({action:'drawStatus',adminKey:key});
 assert.equal(before.participants.length,3);assert.equal(before.result,null);
 assert.equal(before.participants.find(p=>p.id===one.participantId).adjectives,'最新線索');
 const drawn=h.post({action:'draw',adminKey:key});
 assert.equal(drawn.httpStatus,200);assert.equal(drawn.result.pairs.length,3);
 const pairs=drawn.result.pairs;
 assert.equal(new Set(pairs.map(p=>p.giver.id)).size,3);assert.equal(new Set(pairs.map(p=>p.recipient.id)).size,3);
 assert.ok(pairs.every(p=>p.giver.id!==p.recipient.id));
 assert.deepEqual(h.post({action:'draw',adminKey:key}).result,drawn.result);
 const reloaded={...h.ctx};vm.createContext(reloaded);vm.runInContext(source,reloaded);
 const persisted=reloaded.doPost({postData:{contents:JSON.stringify({action:'drawStatus',adminKey:key})}});
 assert.equal(JSON.stringify(persisted.result),JSON.stringify(drawn.result));
 addEntrant(h,4);
 const changed=h.post({action:'draw',adminKey:key});
 assert.equal(changed.rosterChanged,true);assert.deepEqual(changed.result,drawn.result);
 assert.equal(h.sheets.get('交換禮物抽籤').data.length,4);
 assert.equal(h.messages.length,0);
});
test('pairing algorithm always assigns one other recipient to each entrant across group sizes',()=>{
 const h=harness();
 for(let count=2;count<=40;count++){
  const entrants=Array.from({length:count},(_,i)=>({id:(i+1).toString(16).padStart(8,'0')+'-1111-4111-8111-111111111111',name:'名字'+i}));
  for(let trial=0;trial<20;trial++){
   const pairs=h.ctx.makePairs_(entrants);
   assert.equal(h.ctx.validPairs_(pairs),true);
   assert.equal(pairs.length,count);
   assert.equal(entrants[0].id,'00000001-1111-4111-8111-111111111111');
  }
 }
});
test('damaged saved drawings are not silently replaced with another draw',()=>{
 const h=harness();addEntrant(h,1);addEntrant(h,2);
 const drawn=h.post({action:'draw',adminKey:key});assert.equal(drawn.httpStatus,200);
 h.sheets.get('交換禮物抽籤').data.pop();
 assert.equal(h.post({action:'draw',adminKey:key}).httpStatus,503);
 assert.equal(h.sheets.get('交換禮物抽籤').data.length,2);
});

test('host redraw uses the current roster, archives history, and retries do not redraw again',()=>{
 const h=harness();addEntrant(h,1);addEntrant(h,2);addEntrant(h,3);
 const initial=h.post({action:'draw',adminKey:key}).result;
 addEntrant(h,4);
 const request={action:'redraw',adminKey:key,id:crypto.randomUUID(),previousDrawId:initial.id};
 const redrawn=h.post(request);
 assert.equal(redrawn.httpStatus,200);assert.equal(redrawn.result.id,request.id);assert.equal(redrawn.result.pairs.length,4);assert.equal(redrawn.rosterChanged,false);
 assert.ok(h.ctx.validPairs_(redrawn.result.pairs));
 assert.equal(h.sheets.get('交換禮物抽籤').data.length,8);
 assert.deepEqual(h.post(request).result,redrawn.result);assert.equal(h.sheets.get('交換禮物抽籤').data.length,8);
 assert.deepEqual(h.post({action:'drawStatus',adminKey:key}).result,redrawn.result);
 assert.deepEqual(h.post({action:'draw',adminKey:key}).result,redrawn.result);
 const stale={...request,id:crypto.randomUUID()};
 assert.equal(h.post(stale).httpStatus,409);assert.equal(h.sheets.get('交換禮物抽籤').data.length,8);
 const next=h.post({...request,id:crypto.randomUUID(),previousDrawId:redrawn.result.id});
 assert.equal(next.httpStatus,200);
 assert.equal(h.post(request).httpStatus,409);
 assert.equal(h.post({...request,id:initial.id,previousDrawId:next.result.id}).httpStatus,409);
 assert.equal(h.messages.length,0);
});
test('redraw requires a valid current result and at least two submitted identities',()=>{
 const h=harness();const request={action:'redraw',adminKey:key,id:crypto.randomUUID(),previousDrawId:crypto.randomUUID()};
 assert.equal(h.post(request).httpStatus,409);
 addEntrant(h,1);addEntrant(h,2);const initial=h.post({action:'draw',adminKey:key}).result;
 assert.equal(h.post({...request,id:'invalid',previousDrawId:initial.id}).httpStatus,400);
 h.sheets.get('禮物線索').data.pop();
 assert.equal(h.post({...request,previousDrawId:initial.id}).httpStatus,400);
 assert.equal(h.sheets.get('交換禮物抽籤').data.length,3);
});

test('clue deletion requires the host, updates the sheet and draw roster, and is idempotent',()=>{
 const h=harness();const first=addEntrant(h,1);addEntrant(h,2);const removed=addEntrant(h,3,{adjectives:'準備刪除的獨特線索'});
 const original=h.post({action:'draw',adminKey:key}).result;
 assert.equal(h.post({action:'deleteClue',id:removed.id}).httpStatus,401);
 assert.equal(h.post({action:'deleteClue',adminKey:'wrong',id:removed.id}).httpStatus,401);
 assert.equal(h.post({action:'deleteClue',adminKey:key,id:'invalid'}).httpStatus,400);
 const deleted=h.post({action:'deleteClue',adminKey:key,id:removed.id});
 assert.equal(deleted.ok,true);assert.equal(deleted.deleted,true);assert.equal(deleted.clues.length,2);
 assert.equal(h.sheets.get('禮物線索').data.length,3);assert.ok(!deleted.clues.some(r=>r.id===removed.id));
 assert.equal(h.post({action:'deleteClue',adminKey:key,id:removed.id}).deleted,false);
 const draw=h.post({action:'drawStatus',adminKey:key});assert.equal(draw.rosterChanged,true);assert.deepEqual(draw.result,original);
 assert.equal(h.post({action:'sendSummary',adminKey:key,id:mailId}).job.status,'sent');
 assert.ok(!h.messages[0].htmlBody.includes('準備刪除的獨特線索'));
 assert.ok(h.post({action:'list',adminKey:key}).clues.some(r=>r.id===first.id));
});
test('deleting a superseded submission ID cannot delete the replacement',()=>{
 const h=harness();const first=addEntrant(h,1);const second=addEntrant(h,1);
 h.post({action:'deleteClue',adminKey:key,id:first.id});
 assert.equal(h.post({action:'drawStatus',adminKey:key}).participants.length,1);
 h.post({action:'deleteClue',adminKey:key,id:second.id});
 assert.equal(h.post({action:'drawStatus',adminKey:key}).participants.length,0);
});
test('password rotation requires the current key, updates private settings and invalidates the old key',()=>{
 const h=harness();const next='聖誕交換禮物快樂';
 assert.equal(h.post({action:'changePassword',newPassword:next}).httpStatus,401);
 assert.equal(h.post({action:'changePassword',adminKey:key,newPassword:'short'}).httpStatus,400);
 assert.equal(h.post({action:'changePassword',adminKey:key,newPassword:key}).httpStatus,400);
 assert.equal(h.post({action:'list',adminKey:key}).httpStatus,200);
 const result=h.post({action:'changePassword',adminKey:key,newPassword:next});
 assert.equal(result.ok,true);assert.ok(!JSON.stringify(result).includes(next));
 assert.equal(h.sheets.get('主辦人設定').data[1][1],next);
 for(const action of ['list','drawStatus','deleteClue','changePassword'])assert.equal(h.post({action,adminKey:key}).httpStatus,401);
 assert.equal(h.post({action:'list',adminKey:next}).httpStatus,200);
 assert.equal(h.post({action:'drawStatus',adminKey:next}).httpStatus,200);
});

test('new submissions replace the same identity in place, and late retries cannot restore older clues',()=>{
 const h=harness();const first=addEntrant(h,1,{adjectives:'舊線索'});addEntrant(h,2);
 const next=addEntrant(h,1,{adjectives:'新線索'});
 assert.equal(h.sheets.get('禮物線索').data.length,3);
 let records=h.post({action:'list',adminKey:key}).clues;
 assert.equal(records.length,2);assert.equal(records.find(r=>r.participantId===first.participantId).id,next.id);
 assert.equal(h.post(first).httpStatus,200);
 records=h.post({action:'list',adminKey:key}).clues;
 assert.equal(records.find(r=>r.participantId===first.participantId).adjectives,'新線索');
 assert.equal(h.sheets.get('禮物線索').data.length,3);
 assert.equal(h.post({action:'sendSummary',adminKey:key,id:mailId}).job.status,'sent');
 assert.ok(!h.messages[0].htmlBody.includes('舊線索'));assert.ok(h.messages[0].htmlBody.includes('新線索'));
});
test('existing duplicate rows collapse to their latest timestamp without merging different people sharing a name',()=>{
 const h=harness();const first=addEntrant(h,1,{adjectives:'舊內容'});addEntrant(h,2);
 const name=first.name;
 const newest={...first,id:crypto.randomUUID(),adjectives:'最新歷史內容',createdAt:'2099-01-01T00:00:00Z'};
 const old={...first,id:crypto.randomUUID(),adjectives:'更舊內容',createdAt:'2000-01-01T00:00:00Z'};
 for(const record of [newest,old])h.sheets.get('禮物線索').appendRow([record.id,record.initials,record.adjectives,'',JSON.stringify(record),name]);
 // Even before physical cleanup, all exported/read data includes only the latest version.
 const before=h.ctx.allReplies_();assert.equal(before.length,2);assert.equal(before.find(r=>r.participantId===first.participantId).adjectives,newest.adjectives);
 const records=h.post({action:'list',adminKey:key}).clues;
 assert.equal(records.length,2);assert.equal(h.sheets.get('禮物線索').data.length,3);
 assert.equal(records.find(r=>r.participantId===first.participantId).id,newest.id);
 assert.equal(h.post(first).httpStatus,200);assert.equal(h.ctx.allReplies_().find(r=>r.participantId===first.participantId).id,newest.id);
 const another=addEntrant(h,3,{name:name,participantId:first.participantId});
 assert.equal(h.ctx.allReplies_().length,2);
 // A different identity with an identical visible name remains separate.
 addEntrant(h,4);assert.equal(h.ctx.allReplies_().length,3);
 assert.equal(h.sheets.get('禮物線索').data.length,4);
});

test('existing draw keeps the same recipients while showing updated clues',()=>{
 const h=harness();const first=addEntrant(h,1,{adjectives:'原本提示'});addEntrant(h,2);addEntrant(h,3);
 const initial=h.post({action:'draw',adminKey:key}).result;
 addEntrant(h,1,{adjectives:'更新後的提示'});
 const current=h.post({action:'drawStatus',adminKey:key}).result;
 assert.equal(current.id,initial.id);
 assert.deepEqual(current.pairs.map(p=>[p.giver.id,p.recipient.id]),initial.pairs.map(p=>[p.giver.id,p.recipient.id]));
 assert.equal(current.pairs.find(p=>p.recipient.id===first.participantId).recipient.adjectives,'更新後的提示');
});


test('50 distinct names are allocated once across visitors, retries and server reloads; capacity never duplicates',()=>{
 const h=harness();const ids=Array.from({length:51},()=>crypto.randomUUID());
 const names=new Set();const assigned=new Map();
 assert.equal(h.ctx.namePool_().length,50);assert.equal(new Set(h.ctx.namePool_()).size,50);
 for(const name of h.ctx.namePool_())assert.match(name,/^[\u3400-\u9fff]{2,10}$/);
 for(const participantId of ids.slice(0,50)){
  const body={action:'allocateParticipant',participantId,name:'宿醉的栗子饅頭・'+participantId.slice(0,8).toUpperCase()};
  const result=h.post(body);
  assert.equal(result.httpStatus,200);assert.equal(result.participant.id,participantId);
  const base=h.ctx.visibleName_(result.participant.name);assert.equal(names.has(base),false);names.add(base);assigned.set(participantId,result.participant.name);
  assert.deepEqual(h.post(body).participant,result.participant);
  assert.equal(Object.keys(result).sort().join(','),'httpStatus,participant');
 }
 assert.equal(names.size,50);
 const failed=h.post({action:'allocateParticipant',participantId:ids[50]});
 assert.equal(failed.httpStatus,409);assert.match(failed.error,/50/);
 assert.equal(h.sheets.get('匿名名字分配').data.length,51);
 const reloaded={...h.ctx};vm.createContext(reloaded);vm.runInContext(source,reloaded);
 const retained=reloaded.doPost({postData:{contents:JSON.stringify({action:'allocateParticipant',participantId:ids[0]})}});
 assert.equal(retained.httpStatus,200);assert.equal(retained.participant.id,ids[0]);assert.equal(retained.participant.name,assigned.get(ids[0]));
 assert.equal(h.post({action:'allocateParticipant',participantId:'bad'}).httpStatus,400);
 assert.equal(h.ctx.doGet().features.uniqueParticipantNames,true);
});

test('legacy colliding names migrate without losing clues or identities, and submitted names outrank visitors',()=>{
 const h=harness();const records=[];
 for(let i=0;i<3;i++){
  const participantId=crypto.randomUUID();const name=(i===2?'吃著甜點的海獺師傅':'宿醉的栗子饅頭')+'・'+participantId.slice(0,8).toUpperCase();
  const record={...response,id:crypto.randomUUID(),participantId,name,adjectives:'保留線索'+i,createdAt:'2026-12-0'+(i+1)+'T00:00:00Z'};
  records.push(record);h.sheets.get('禮物線索').appendRow([record.id,record.initials,record.adjectives,'',JSON.stringify(record),name]);
 }
 const visitor=h.post({action:'allocateParticipant',participantId:crypto.randomUUID(),name:records[0].name});
 assert.equal(visitor.httpStatus,200);assert.notEqual(h.ctx.visibleName_(visitor.participant.name),'宿醉的栗子饅頭');
 const listed=h.post({action:'list',adminKey:key}).clues;
 assert.equal(listed.length,3);assert.equal(new Set(listed.map(r=>h.ctx.visibleName_(r.name))).size,3);
 assert.equal(listed.find(r=>r.participantId===records[0].participantId).name,records[0].name);
 assert.equal(listed.find(r=>r.participantId===records[2].participantId).name,records[2].name);
 for(const record of records){
  const saved=listed.find(r=>r.participantId===record.participantId);
  assert.equal(saved.id,record.id);assert.equal(saved.adjectives,record.adjectives);assert.equal(saved.createdAt,record.createdAt);
  const allocation=h.post({action:'allocateParticipant',participantId:record.participantId,name:record.name});
  assert.equal(allocation.participant.name,saved.name);
 }
 assert.equal(h.messages.length,0);
});

test('submission uses its reserved name, deletion does not recycle it, and visitors do not enter drawings',()=>{
 const h=harness();const participantId=crypto.randomUUID();
 const reserved=h.post({action:'allocateParticipant',participantId}).participant;
 assert.equal(h.post({action:'drawStatus',adminKey:key}).participants.length,0);
 const input={...response,id:crypto.randomUUID(),participantId,name:'隨便亂改的名字・'+participantId.slice(0,8).toUpperCase()};
 assert.equal(h.post(input).participant.name,reserved.name);
 assert.equal(h.post(input).participant.name,reserved.name);
 assert.equal(h.post({action:'list',adminKey:key}).clues[0].name,reserved.name);
 assert.equal(h.post({action:'deleteClue',adminKey:key,id:input.id}).deleted,true);
 assert.equal(h.post({action:'allocateParticipant',participantId}).participant.name,reserved.name);
 const secondId=crypto.randomUUID();
 const next=h.post({action:'allocateParticipant',participantId:secondId,name:reserved.name}).participant;
 assert.notEqual(h.ctx.visibleName_(next.name),h.ctx.visibleName_(reserved.name));
 assert.equal(h.post({action:'drawStatus',adminKey:key}).participants.length,0);
});


test('collision migration preserves saved recipient assignments and synchronizes names in the drawing',()=>{
 const h=harness();const entrants=[];
 for(let i=0;i<3;i++){
  const id=crypto.randomUUID();const name='宿醉的栗子饅頭・'+id.slice(0,8).toUpperCase();
  const record={...response,id:crypto.randomUUID(),participantId:id,name,createdAt:'2026-12-01T00:00:00Z'};
  h.sheets.get('禮物線索').appendRow([record.id,record.initials,record.adjectives,'',JSON.stringify(record),name]);
  entrants.push({id,name,initials:record.initials,adjectives:record.adjectives});
 }
 // Persist a result from before the unique-name update without invoking migration.
 const initial=h.ctx.saveDrawing_(entrants,crypto.randomUUID());
 const current=h.post({action:'drawStatus',adminKey:key}).result;
 assert.equal(current.id,initial.id);
 assert.deepEqual(current.pairs.map(p=>[p.giver.id,p.recipient.id]),initial.pairs.map(p=>[p.giver.id,p.recipient.id]));
 assert.equal(new Set(current.pairs.map(p=>h.ctx.visibleName_(p.giver.name))).size,3);
 assert.equal(h.sheets.get('交換禮物抽籤').data.length,4);
});


test('empty sheet rows do not block allocation or submission, and cleanup keeps correct physical rows',()=>{
 const h=harness();const first=addEntrant(h,1);
 h.sheets.get('禮物線索').appendRow(['','','','','','']);
 h.sheets.get('匿名名字分配').appendRow(['','']);
 const second=addEntrant(h,2);
 assert.equal(h.post({action:'allocateParticipant',participantId:first.participantId}).httpStatus,200);
 assert.equal(h.post({action:'list',adminKey:key}).clues.length,2);
 assert.equal(h.post({action:'deleteClue',adminKey:key,id:second.id}).deleted,true);
 const left=h.post({action:'list',adminKey:key}).clues;
 assert.equal(left.length,1);assert.equal(left[0].id,first.id);
 assert.equal(h.post({...first,id:crypto.randomUUID(),adjectives:'更新後'}).httpStatus,200);
 assert.equal(h.post({action:'list',adminKey:key}).clues[0].adjectives,'更新後');
});

test('damaged nonempty rows are preserved and errors identify their category without disclosing data',()=>{
 const h=harness();h.post(response);
 const marker='private-cell-content-never-log';
 h.sheets.get('禮物線索').appendRow(['broken','ㄇ',marker,'','{'+marker]);
 const before=JSON.stringify(h.sheets.get('禮物線索').data);
 const result=h.post({action:'allocateParticipant',participantId:crypto.randomUUID()});
 assert.equal(result.httpStatus,503);assert.equal(result.code,'REPLIES_JSON');
 assert.equal(JSON.stringify(h.sheets.get('禮物線索').data),before);
 assert.ok(!JSON.stringify(result).includes(marker));assert.ok(!h.logs.join('').includes(marker));
 assert.ok(h.logs.some(text=>text.includes('REPLIES_JSON')&&text.includes('3')));
 const report=h.ctx.diagnoseStorage();assert.ok(report.some(check=>check.code==='REPLIES_JSON'&&check.row===3));
 assert.equal(JSON.stringify(h.sheets.get('禮物線索').data),before);
});

test('read-only owner diagnosis works before first allocation and reports broken name records',()=>{
 const h=harness();const before=JSON.stringify([...h.sheets].map(([name,s])=>[name,s.data]));
 const healthy=h.ctx.diagnoseStorage();assert.ok(healthy.every(check=>check.ok));
 assert.equal(JSON.stringify([...h.sheets].map(([name,s])=>[name,s.data])),before);
 assert.equal(h.messages.length,0);assert.equal(h.post({action:'diagnoseStorage'}).httpStatus,400);
 const first=addEntrant(h,1);
 h.sheets.get('匿名名字分配').appendRow([first.participantId,first.name]);
 const report=h.ctx.diagnoseStorage();assert.ok(report.some(check=>check.code==='NAMES_DUPLICATE'&&check.row===3));
 const result=h.post({action:'allocateParticipant',participantId:crypto.randomUUID()});
 assert.equal(result.code,'NAMES_DUPLICATE');assert.ok(!JSON.stringify(result).includes(first.name));
 assert.ok(!h.logs.join('').includes(key));assert.ok(!h.logs.join('').includes(first.name));
});

test('waiting for another writer produces a retryable busy error and no reservation',()=>{
 const h=harness();h.ctx.LockService.getScriptLock=()=>({waitLock(){throw new Error('timeout');},releaseLock(){assert.fail('unacquired lock');}});
 const result=h.post({action:'allocateParticipant',participantId:crypto.randomUUID()});
 assert.equal(result.httpStatus,503);assert.equal(result.code,'STORAGE_BUSY');
 assert.equal(h.sheets.has('匿名名字分配'),false);
});
