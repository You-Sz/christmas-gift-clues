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
  const data=[headers];
  const s={data,getLastRow:()=>data.length,appendRow:row=>data.push([...row]),getRange:(r,c,n=1,m=1)=>({getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>data[r-1+i]?.[c-1+j]??'')),setValue:v=>{data[r-1][c-1]=v;}})};
  sheets.set(name,s);return s;
 }
 sheet('禮物線索',['id','initials','adjectives','time','raw']);sheet('寄信紀錄',['id','status','created','sent','count']);
 const messages=[];let fail=false;let quota=100;
 const ctx={console,PropertiesService:{getScriptProperties:()=>({getProperty:n=>({SPREADSHEET_ID:'private-sheet',ADMIN_KEY_HASH:crypto.createHash('sha256').update(key).digest('hex')})[n]})},SpreadsheetApp:{openById:()=>({getSheetByName:n=>sheets.get(n)}),flush:()=>{}},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],formatDate:d=>d.toISOString(),newBlob:s=>({getBytes:()=>Buffer.from(s)})},MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:m=>{messages.push(m);if(fail)throw new Error('simulated uncertain outcome');}},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {ctx,sheets,messages,post:b=>ctx.doPost({postData:{contents:JSON.stringify(b)}}),fail:()=>{fail=true;},noQuota:()=>{quota=0;}};
}
const response={participantId:'abc12345-2222-4444-8888-123456789abc',name:'雪花小熊・ABC12345',id:'cc15e2d5-e482-49c3-8abc-a84b713218bb',initials:'ㄇ ㄎ ㄅ',adjectives:'柔軟',action:'submit',website:''};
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
 const rows=h.post({action:'list',adminKey:key}).clues;assert.equal(rows[0].name,response.name);assert.equal(rows[1].name,response.name);
 assert.equal(h.post({...response,id:'cff23456-2222-4444-8888-123456789abc',name:'<script>'}).httpStatus,400);
 assert.equal(h.post({...response,participantId:undefined,name:undefined}).httpStatus,400);
 const legacy={id:'old-response',initials:'ㄇ',adjectives:'舊資料',createdAt:'2026-12-01T00:00:00Z'};
 h.sheets.get('禮物線索').appendRow([legacy.id,legacy.initials,legacy.adjectives,'',JSON.stringify(legacy)]);
 assert.equal(h.post({action:'list',adminKey:key}).clues.length,3);
 assert.equal(h.post({action:'sendSummary',id:mailId,adminKey:key}).job.status,'sent');
 assert.ok(h.messages[0].htmlBody.includes('未分配（舊回覆）'));
});
