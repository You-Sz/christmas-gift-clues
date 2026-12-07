/** Paste this entire file into a standalone Google Apps Script project.
 * Run setup once as weiyousz0328@gmail.com, then deploy as a public Web app.
 * No passwords or form responses belong in this source repository.
 */
const RECIPIENT = 'weiyousz0328@gmail.com';
const WEBSITE = 'https://you-sz.github.io/christmas-gift-clues/';
const REPLIES = '禮物線索';
const JOBS = '寄信紀錄';
const DRAWINGS = '交換禮物抽籤';
const SUBMISSIONS = '線索提交紀錄';
const IDENTITIES = '匿名名字分配';
// Exactly 50 character-specific names. Allocation is serialized by the script lock.
const CHARACTER_NAMES = {
  '吉伊卡哇':['頭上長香菇的','緊張到哭的','準備除草考的','抱著布偶的','吃著布丁的','拿著討伐棒的','和朋友跳舞的'],
  '小八':['唱著獨白的','努力打氣的','吐著舌頭的','住在山洞裡的','拿著藍色討伐棒的','唱著歌的','陪朋友練習的'],
  '烏薩奇':['大喊呀哈的','突然烏拉的','精力用不完的','拿著奇怪道具的','咬著披薩的','突然衝出去的'],
  '莫莫咖':['拼命裝可愛的','要求被誇獎的','甩著大尾巴的','想被摸頭的','搶著吃點心的','呼喚大強的'],
  '栗子饅頭':['宿醉的','喝完大嘆氣的','拿著下酒菜的','品嘗美食的','紅著鼻子的','準備乾杯的'],
  '海獺師傅':['討伐榜首的','吃著甜點的','教大家討伐的','肌肉結實的','扛著討伐棒的','照顧後輩的'],
  '獅薩':['拉麵店打工的','崇拜師傅的','努力打工的','戴著頭巾的','端著拉麵的','認真學做麵的'],
  '古本屋':['戴螃蟹髮箍的','擺攤賣書的','陪著莫莫咖的','害羞臉紅的','珍惜朋友的','整理舊書的']
};
function namePool_(){return Object.keys(CHARACTER_NAMES).reduce(function(all,character){return all.concat(CHARACTER_NAMES[character].map(function(prefix){return prefix+character;}));},[]);}
function visibleName_(name){return typeof name==='string'?name.replace(/・[0-9A-F]{8}$/i,'').replace(/風獅爺$/,'獅薩'):'';}
function internalName_(base,id){return base+'・'+id.slice(0,8).toUpperCase();}
function freeName_(used,preferred){
  const free=namePool_().filter(function(name){return !used.has(name);});
  if(!free.length)throw new Error('NAME_POOL_FULL');
  return free.includes(preferred)?preferred:free[Math.floor(Math.random()*free.length)];
}
// Call only while holding the script lock. Existing replies take priority over new visitors.
// The registry survives clue deletion, so another person cannot inherit a remembered name.
function nameRegistry_(){
  const book=book_();let sheet=book.getSheetByName(IDENTITIES);
  if(!sheet){sheet=book.insertSheet(IDENTITIES);sheet.appendRow(['匿名身分代碼','專屬名字（請勿修改）']);sheet.setFrozenRows(1);}
  const state=readNameRegistry_(sheet);
  const registry=state.registry;const used=state.used;
  const existingIds=new Set(registry.keys());
  const entries=replyEntries_(book.getSheetByName(REPLIES));
  const pending=latestEntries_(entries).filter(function(e){return validId_(e.record.participantId)&&!registry.has(e.record.participantId);});
  pending.sort(function(a,b){return (Date.parse(a.record.createdAt)||0)-(Date.parse(b.record.createdAt)||0)||a.row-b.row;});
  // Preserve every available historical name before randomly assigning replacements for collisions.
  pending.forEach(function(e){const r=e.record;const base=visibleName_(r.name);if(namePool_().includes(base)&&!used.has(base)){registry.set(r.participantId,internalName_(base,r.participantId));used.add(base);}});
  pending.forEach(function(e){const id=e.record.participantId;if(!registry.has(id)){const base=freeName_(used);registry.set(id,internalName_(base,id));used.add(base);}});
  const fresh=Array.from(registry).filter(function(row){return !existingIds.has(row[0]);});
  if(fresh.length)sheet.getRange(sheet.getLastRow()+1,1,fresh.length,2).setValues(fresh);
  // Retry-safe migration: retain identities, clues, timestamps and draw pairings; only sync names.
  let changed=false;
  entries.forEach(function(e){const canonical=registry.get(e.record.participantId);if(canonical&&canonical!==e.record.name){e.record.name=canonical;book.getSheetByName(REPLIES).getRange(e.row,5,1,2).setValues([[JSON.stringify(e.record),canonical]]);changed=true;}});
  if(fresh.length||changed)SpreadsheetApp.flush();
  return {sheet:sheet,registry:registry,used:used};
}
function reserveName_(participantId,preferred){
  const state=nameRegistry_();let name=state.registry.get(participantId);
  if(!name){name=internalName_(freeName_(state.used,visibleName_(preferred)),participantId);state.sheet.appendRow([participantId,name]);SpreadsheetApp.flush();}
  return {id:participantId,name:name};
}
function allocateParticipant_(body){
  if(!validId_(body.participantId))return reply_({error:'匿名身分資料無效，請重新整理。'},400);
  return withLock_(function(){return reply_({participant:reserveName_(body.participantId,body.name)});});
}


function storageError_(code,sheet,row){
  const error=new Error(code);error.storageCode=code;error.storageSheet=sheet||'';error.storageRow=row||0;return error;
}
function emptyCell_(value){return value===''||value===null||value===undefined||(typeof value==='string'&&!value.trim());}
function readNameRegistry_(sheet){
  const registry=new Map();const used=new Set();
  if(!sheet||sheet.getLastRow()<2)return {registry:registry,used:used};
  sheet.getRange(2,1,sheet.getLastRow()-1,2).getValues().forEach(function(row,index){
    if(row.every(emptyCell_))return;
    const base=visibleName_(row[1]);
    if(!validId_(row[0])||!namePool_().includes(base)||row[1]!==internalName_(base,row[0]))throw storageError_('NAMES_FORMAT',IDENTITIES,index+2);
    if(registry.has(row[0])||used.has(base))throw storageError_('NAMES_DUPLICATE',IDENTITIES,index+2);
    registry.set(row[0],row[1]);used.add(base);
  });
  return {registry:registry,used:used};
}
function publicStorageError_(error){
  const message=String(error&&error.message||'');
  const code=error&&error.storageCode||
    (/permission|authorization|access denied|do not have access|權限|授權/i.test(message)?'SHEET_ACCESS':
     /too many times|quota|limit exceeded|配額/i.test(message)?'GOOGLE_QUOTA':'GOOGLE_UNAVAILABLE');
  const messages={
    SHEET_ACCESS:'Google 儲存權限需要主辦人重新確認，請聯絡主辦人。',
    SHEET_MISSING:'儲存分頁遺失，請聯絡主辦人檢查。',
    REPLIES_JSON:'線索紀錄格式異常，請聯絡主辦人檢查。',
    REPLIES_FORMAT:'線索紀錄有不完整資料，請聯絡主辦人檢查。',
    NAMES_FORMAT:'名字分配紀錄格式異常，請聯絡主辦人檢查。',
    NAMES_DUPLICATE:'名字分配紀錄有重複，請聯絡主辦人檢查。',
    STORAGE_BUSY:'目前有其他人正在儲存，請稍後再重試。',
    GOOGLE_QUOTA:'Google 服務暫時達到使用額度，請稍後重試。',
    GOOGLE_UNAVAILABLE:'Google 儲存服務暫時無法處理，請稍後重試。'
  };
  // Never log raw exceptions: spreadsheet IDs, passwords or cell contents can occur in them.
  const frames=[];const pattern=/^\s*at\s+([A-Za-z0-9_.$<>]+)\s*\([^():\n]+:(\d+)(?::\d+)?\)/gm;
  let match;while((match=pattern.exec(String(error&&error.stack||'')))&&frames.length<5)frames.push({fn:match[1],line:Number(match[2])});
  console.error(JSON.stringify({code:code,sheet:error&&error.storageSheet||'',row:error&&error.storageRow||0,frames:frames}));
  return {code:code,error:(messages[code]||messages.GOOGLE_UNAVAILABLE)+'（'+code+'）'};
}
// Owner-only editor diagnostic: run from Apps Script, never exposed as a Web app action.
// Read-only; prints status and row numbers only, never passwords, names or clue contents.
function diagnoseStorage(){
  const report=[];
  try{
    withLock_(function(){
      const book=book_();report.push({check:'試算表存取',ok:true});
      let entries;
      try{entries=replyEntries_(book.getSheetByName(REPLIES));report.push({check:'線索資料',ok:true});}
      catch(error){const result=publicStorageError_(error);report.push({check:'線索資料',ok:false,code:result.code,row:error.storageRow||0});}
      let state;
      try{state=readNameRegistry_(book.getSheetByName(IDENTITIES));report.push({check:'名字分配資料',ok:true});}
      catch(error){const result=publicStorageError_(error);report.push({check:'名字分配資料',ok:false,code:result.code,row:error.storageRow||0});}
      if(entries&&state){
        const pending=latestEntries_(entries).filter(function(e){return validId_(e.record.participantId)&&!state.registry.has(e.record.participantId);});
        const remaining=namePool_().length-state.registry.size-pending.length;
        report.push({check:'名字剩餘容量',ok:remaining>0,code:remaining>0?'OK':'NAME_POOL_FULL'});
      }
      const ledger=book.getSheetByName(SUBMISSIONS);
      if(ledger)submissionIds_(ledger);
      report.push({check:'提交紀錄讀取',ok:true});
    });
  }catch(error){const result=publicStorageError_(error);report.push({check:'Google 儲存存取',ok:false,code:result.code});}
  console.log(JSON.stringify(report));return report;
}

function setup() {
  const account = Session.getEffectiveUser().getEmail();
  if (account.toLowerCase() !== RECIPIENT) throw new Error('請使用 ' + RECIPIENT + ' 登入並執行設定。');
  // Request the send-mail permission now, never on an anonymous visitor's behalf.
  MailApp.getRemainingDailyQuota();
  const properties = PropertiesService.getScriptProperties();
  let id = properties.getProperty('SPREADSHEET_ID');
  let book;
  if (id) book = SpreadsheetApp.openById(id);
  else {
    book = SpreadsheetApp.create('聖誕交換禮物｜匿名線索');
    properties.setProperty('SPREADSHEET_ID', book.getId());
  }
  let replies = book.getSheetByName(REPLIES);
  if (!replies) {
    replies = book.getSheets()[0];
    replies.setName(REPLIES);
    replies.appendRow(['回覆代碼', '禮物開頭的注音', '形容詞', '提交時間（台北）', '原始資料（請勿修改）']);
    replies.setFrozenRows(1); replies.hideColumns(5);
    replies.setColumnWidth(2, 180); replies.setColumnWidth(3, 360); replies.setColumnWidth(4, 190);
  }
  if (!book.getSheetByName(JOBS)) {
    const jobs = book.insertSheet(JOBS);
    jobs.appendRow(['寄送代碼', '狀態', '建立時間', '寄送時間', '回覆數量']);
    jobs.setFrozenRows(1);
  }
  let settings = book.getSheetByName('主辦人設定');
  if (!settings) settings = book.insertSheet('主辦人設定');
  if (!properties.getProperty('ADMIN_KEY_HASH')) {
    const key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    properties.setProperty('ADMIN_KEY_HASH', hash_(key));
    settings.getRange(1, 1, 5, 2).setValues([
      ['項目', '內容（這份試算表請保持私人）'],
      ['網站管理密碼', key],
      ['公開表單網址', WEBSITE],
      ['總表收件人', RECIPIENT],
      ['提醒', '只有網站公開。不要公開分享這份試算表，也不要把管理密碼貼到 GitHub。']
    ]);
    settings.setColumnWidth(1, 180); settings.setColumnWidth(2, 520);
  }
  ensureNameColumn_(book.getSheetByName(REPLIES));
  SpreadsheetApp.flush();
  console.log('設定完成。請開啟這份私人試算表，在「主辦人設定」分頁查看網站管理密碼：' + book.getUrl());
}

function doGet() {
  return reply_({service: 'christmas-gift-clues', ready: !!PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'), features:{participantNames:true,drawing:true,redraw:true,adminManagement:true,latestClueOnly:true,uniqueParticipantNames:true,nameCapacity:50,storageDiagnostics:true}});
}

function doPost(event) {
  try {
    const raw = event && event.postData && event.postData.contents;
    if (typeof raw !== 'string' || raw.length > 16000) return reply_({error: '內容太長或格式無效。'}, 400);
    let body;
    try { body = JSON.parse(raw); } catch (_) { return reply_({error: '要求格式無效。'}, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply_({error:'要求格式無效。'},400);
    if (!PropertiesService.getScriptProperties().getProperty('ADMIN_KEY_HASH')) return reply_({error:'主辦人尚未完成 Google 端設定。'},503);
    if (body.action === 'allocateParticipant') return allocateParticipant_(body);
    if (body.action === 'submit') return submit_(body);
    if (!['list', 'mailStatus', 'sendSummary', 'drawStatus', 'draw', 'redraw', 'deleteClue', 'changePassword'].includes(body.action)) return reply_({error:'無效的操作。'},400);
    if (!authorized_(body.adminKey)) return reply_({error:'管理密碼不正確，請使用新試算表「主辦人設定」內的網站管理密碼。'},401);
    if (body.action === 'deleteClue') return deleteClue_(body);
    if (body.action === 'changePassword') return changePassword_(body);
    if (body.action === 'drawStatus') return withLock_(function(){return reply_(drawingState_());});
    if (body.action === 'draw') return draw_();
    if (body.action === 'redraw') return redraw_(body);
    if (body.action === 'list') return reply_({features:{drawing:true,adminManagement:true},clues: withLock_(function () { compactReplies_();return allReplies_().reverse().slice(0,5000); })});
    if (body.action === 'mailStatus') return reply_({configured:true,recipient:RECIPIENT,job:withLock_(latestJob_)});
    return sendSummary_(body);
  } catch (error) {
    if(error && error.message==='NAME_POOL_FULL')return reply_({error:'50 個匿名名字已全部分配，請聯絡主辦人增加名額。'},409);
    return reply_(publicStorageError_(error),503);
  }
}

function submit_(body) {
  const error = validateClues_(body);
  if (error) return reply_({error:error},400);
  return withLock_(function () {
    const participant=reserveName_(body.participantId,body.name);
    const sheet = book_().getSheetByName(REPLIES);
    const entries=replyEntries_(sheet);
    const ledger=submissionSheet_();const seen=submissionIds_(ledger);
    if(seen.has(body.id)||entries.some(function(e){return e.record.id===body.id;}))return reply_({ok:true,participant:participant});
    const matches=entries.filter(function(e){return e.record.participantId===body.participantId;});
    const name=participant.name;
    // Remember superseded IDs before replacing content, so a late network retry cannot restore old clues.
    rememberSubmissions_(ledger,seen,matches.map(function(e){return e.record.id;}));
    const record={id:body.id,participantId:body.participantId,name:name,initials:body.initials.trim(),adjectives:body.adjectives,createdAt:new Date().toISOString()};
    const row=[record.id,safeCell_(record.initials),safeCell_(record.adjectives),Utilities.formatDate(new Date(record.createdAt),'Asia/Taipei','yyyy/MM/dd HH:mm:ss'),JSON.stringify(record),safeCell_(record.name)];
    ensureNameColumn_(sheet);
    if(matches.length){
      const target=matches[0].row;
      sheet.getRange(target,1,1,6).setValues([row]);
      rememberSubmissions_(ledger,seen,[record.id]);
      matches.filter(function(e){return e.row!==target;}).sort(function(a,b){return b.row-a.row;}).forEach(function(e){sheet.deleteRow(e.row);});
    }else{
      sheet.appendRow(row);rememberSubmissions_(ledger,seen,[record.id]);
    }
    SpreadsheetApp.flush();
    return reply_({ok:true,participant:participant});
  });
}

function sendSummary_(body) {
  if (!validId_(body.id)) return reply_({error:'無效的寄送代碼。'},400);
  const prepared = withLock_(function () {
    const sheet = book_().getSheetByName(JOBS);
    const existing = findRow_(sheet,body.id);
    if (existing) return {existing: jobFromRow_(sheet.getRange(existing,1,1,5).getValues()[0])};
    const records = allReplies_();
    if (!records.length) return {error:'目前沒有回覆可寄送。'};
    if (MailApp.getRemainingDailyQuota() < 1) return {error:'今天的 Google 寄信額度已用完，請明天再試。'};
    const now = new Date().toISOString();
    sheet.appendRow([body.id,'sending',now,'',records.length]);
    SpreadsheetApp.flush();
    return {records:records,row:sheet.getLastRow(),createdAt:now};
  });
  if (prepared.error) return reply_({error:prepared.error},400);
  if (prepared.existing) return reply_({job:prepared.existing,recipient:RECIPIENT});
  let status='sent'; let sentAt='';
  try {
    const content=mailContent_(prepared.records);
    const mail={to:RECIPIENT,subject:'聖誕交換禮物線索總表（共 '+prepared.records.length+' 份）',body:content.text,htmlBody:content.html,name:'聖誕交換禮物'};
    // Keep larger tables complete in an HTML attachment instead of truncating rows.
    if (Utilities.newBlob(content.html).getBytes().length > 150000) {
      mail.body='完整回覆總表請見附件，共 '+prepared.records.length+' 份。';
      mail.htmlBody='<p>完整回覆總表請見附件，共 '+prepared.records.length+' 份。</p>';
      mail.attachments=[Utilities.newBlob(content.html,'text/html','christmas-gift-clues.html')];
    }
    MailApp.sendEmail(mail);
    sentAt=new Date().toISOString();
  } catch (_) {
    // Google may have accepted the message before a timeout. Do not automatically replay.
    status='unknown';
  }
  withLock_(function () {
    const sheet=book_().getSheetByName(JOBS);
    sheet.getRange(prepared.row,2).setValue(status);
    sheet.getRange(prepared.row,4).setValue(sentAt);
    SpreadsheetApp.flush();
  });
  return reply_({recipient:RECIPIENT,job:{id:body.id,status:status,createdAt:prepared.createdAt,sentAt:sentAt||null}});
}

function mailContent_(records) {
  const headers=['序號','名字','禮物開頭的注音','形容詞','提交時間（台北）'];
  const rows=records.map(function (r,i) { return [i+1,r.name||'未分配（舊回覆）',r.initials,r.adjectives,Utilities.formatDate(new Date(r.createdAt),'Asia/Taipei','yyyy/MM/dd HH:mm:ss')]; });
  const head=headers.map(function(h){return '<th style="border:1px solid #dce2d8;padding:12px;text-align:left">'+h+'</th>';}).join('');
  const cells=rows.map(function(row){return '<tr>'+row.map(function(value){return '<td style="border:1px solid #dce2d8;padding:12px;vertical-align:top;white-space:pre-wrap">'+escapeHtml_(String(value)).replace(/\r\n|\n|\r/g,'<br/>')+'</td>';}).join('')+'</tr>';}).join('');
  return {text:'聖誕交換禮物線索總表\n'+rows.map(function(r){return r.join('｜');}).join('\n'),html:'<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><body style="font-family:sans-serif;color:#234d40"><h2>聖誕交換禮物線索總表</h2><p>共 '+records.length+' 份回覆。</p><table style="width:100%;border-collapse:collapse"><thead style="background:#edf2e9"><tr>'+head+'</tr></thead><tbody>'+cells+'</tbody></table></body></html>'};
}

function validateClues_(body) {
  if (!validId_(body.id)) return '提交代碼無效，請重新整理。';
  if (body.website) return '無法提交，請重新整理。';
  if (!validId_(body.participantId)||typeof body.name!=='string'||!/^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/.test(body.name)||!body.name.endsWith(body.participantId.slice(0,8).toUpperCase())) return '名字資料無效，請重新整理網頁再送出。';
  if (typeof body.initials!=='string'||!body.initials.trim()||body.initials.length>40||!/^[ㄅ-ㄩˊˇˋ˙\s、，,／/・·-]+$/.test(body.initials)||!/[ㄅ-ㄩ]/.test(body.initials)) return '請填寫禮物開頭的注音。';
  if (typeof body.adjectives!=='string'||!body.adjectives.trim()) return '請填寫形容禮物的形容詞。';
  // Google Sheets limits individual cell content. The form request is already bounded at 16,000 characters.
  return null;
}
function ensureNameColumn_(sheet) { if(sheet.getRange(1,6).getValues()[0][0]!=='名字') sheet.getRange(1,6).setValue('名字'); }
function validId_(value) { return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function safeCell_(value) { return /^[\s]*[=+@-]/.test(value)||/^[\t\r]/.test(value)?"'"+value:value; }
function escapeHtml_(value) { return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function hash_(value) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join(''); }
function authorized_(key) { return typeof key==='string'&&key.length<=200&&!!key&&hash_(key)===PropertiesService.getScriptProperties().getProperty('ADMIN_KEY_HASH'); }
function book_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')); }
function findRow_(sheet,id) {
  if (sheet.getLastRow()<2) return 0;
  const ids=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues();
  const index=ids.findIndex(function(row){return row[0]===id;});
  return index<0?0:index+2;
}
function replyEntries_(sheet) {
  if(!sheet)throw storageError_('SHEET_MISSING',REPLIES);
  if(sheet.getLastRow()<2)return [];
  const entries=[];
  sheet.getRange(2,1,sheet.getLastRow()-1,6).getValues().forEach(function(row,index){
    // Empty physical rows are normal after manual clearing; keep their original row numbers.
    if(row.every(emptyCell_))return;
    let record;
    try{record=JSON.parse(row[4]);}catch(_){throw storageError_('REPLIES_JSON',REPLIES,index+2);}
    if(!record||typeof record!=='object'||Array.isArray(record)||typeof record.id!=='string'||!record.id||typeof record.initials!=='string'||typeof record.adjectives!=='string'||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt)))throw storageError_('REPLIES_FORMAT',REPLIES,index+2);
    entries.push({row:index+2,record:record});
  });
  return entries;
}
function latestEntries_(entries) {
  const latest=new Map();
  entries.forEach(function(entry){
    const r=entry.record;const key=validId_(r.participantId)?'person:'+r.participantId:'reply:'+r.id;
    const previous=latest.get(key);
    if(!previous||(Date.parse(r.createdAt)||0)>=(Date.parse(previous.record.createdAt)||0))latest.set(key,entry);
  });
  return Array.from(latest.values());
}
function allReplies_() {
  nameRegistry_();
  return latestEntries_(replyEntries_(book_().getSheetByName(REPLIES))).map(function(e){return e.record;}).sort(function(a,b){return (Date.parse(a.createdAt)||0)-(Date.parse(b.createdAt)||0);});
}
function submissionSheet_() {
  const book=book_();let sheet=book.getSheetByName(SUBMISSIONS);
  if(!sheet){sheet=book.insertSheet(SUBMISSIONS);sheet.appendRow(['已接受的提交代碼']);sheet.setFrozenRows(1);}
  return sheet;
}
function submissionIds_(sheet) {
  return new Set(sheet.getLastRow()<2?[]:sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues().map(function(row){return row[0];}));
}
function rememberSubmissions_(sheet,seen,ids) {
  const fresh=[];ids.forEach(function(id){if(id&&!seen.has(id)){seen.add(id);fresh.push([id]);}});
  if(fresh.length)sheet.getRange(sheet.getLastRow()+1,1,fresh.length,1).setValues(fresh);
}
function compactReplies_() {
  const sheet=book_().getSheetByName(REPLIES);const entries=replyEntries_(sheet);
  const keep=new Set(latestEntries_(entries).map(function(e){return e.row;}));
  const removed=entries.filter(function(e){return !keep.has(e.row);});
  if(!removed.length)return;
  const ledger=submissionSheet_();rememberSubmissions_(ledger,submissionIds_(ledger),entries.map(function(e){return e.record.id;}));
  removed.sort(function(a,b){return b.row-a.row;}).forEach(function(e){sheet.deleteRow(e.row);});
  SpreadsheetApp.flush();
}
function jobFromRow_(row) { return {id:row[0],status:row[1],createdAt:row[2],sentAt:row[3]||null}; }
function latestJob_() {
  const sheet=book_().getSheetByName(JOBS);
  if (sheet.getLastRow()<2) return null;
  const last=sheet.getLastRow();const row=sheet.getRange(last,1,1,5).getValues()[0];
  if (row[1]==='sending'&&Date.now()-new Date(row[2]).getTime()>10*60*1000) {row[1]='unknown';sheet.getRange(last,2).setValue('unknown');}
  return jobFromRow_(row);
}
function withLock_(fn) { const lock=LockService.getScriptLock();try{lock.waitLock(20000);}catch(_){throw storageError_('STORAGE_BUSY');}try{return fn();}finally{lock.releaseLock();} }
function reply_(value,status) { return ContentService.createTextOutput(JSON.stringify(Object.assign({httpStatus:status||200},value))).setMimeType(ContentService.MimeType.JSON); }


// Pairings are only returned after doPost's administrator authentication.
function drawingParticipants_() {
  const unique = new Map();
  allReplies_().forEach(function(record){
    if(validId_(record.participantId)&&typeof record.name==='string'&&record.name.trim()) {
      // Repeated responses from one anonymous identity count once; use its latest clues.
      unique.set(record.participantId,{id:record.participantId,name:record.name,initials:record.initials,adjectives:record.adjectives});
    }
  });
  return Array.from(unique.values());
}
function drawingSheet_() {
  const book=book_();let sheet=book.getSheetByName(DRAWINGS);
  if(!sheet){
    sheet=book.insertSheet(DRAWINGS);
    sheet.appendRow(['抽籤代碼','抽籤時間','送禮人','收禮人','收禮人的注音','收禮人的形容詞','配對資料（請勿修改）']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}
function savedDrawing_() {
  const sheet=book_().getSheetByName(DRAWINGS);
  if(!sheet||sheet.getLastRow()<2)return null;
  const history=sheet.getRange(2,7,sheet.getLastRow()-1,1).getValues().map(function(row){return JSON.parse(row[0]);});
  const first=history[history.length-1];const expected=first.participantCount;
  const rows=history.filter(function(row){return row.id===first.id;});
  const pairs=rows.map(function(row){return row.pair;});
  if(!Number.isInteger(expected)||expected<2||rows.length!==expected||rows.some(function(row){return row.id!==first.id||row.participantCount!==expected;})||!validPairs_(pairs))throw new Error('Incomplete drawing');
  return {id:first.id,createdAt:first.createdAt,pairs:pairs};
}
function validPairs_(pairs) {
  if(pairs.length<2)return false;
  const givers=new Set();const recipients=new Set();
  for(let i=0;i<pairs.length;i++){
    const pair=pairs[i];
    if(!pair.giver||!pair.recipient||!validId_(pair.giver.id)||!validId_(pair.recipient.id)||pair.giver.id===pair.recipient.id)return false;
    givers.add(pair.giver.id);recipients.add(pair.recipient.id);
  }
  return givers.size===pairs.length&&recipients.size===pairs.length&&Array.from(givers).every(function(id){return recipients.has(id);});
}
function drawingState_() {
  const participants=drawingParticipants_();const result=savedDrawing_();
  const current=new Map(participants.map(function(p){return [p.id,p];}));
  if(result)result.pairs=result.pairs.map(function(pair){return {giver:current.get(pair.giver.id)||pair.giver,recipient:current.get(pair.recipient.id)||pair.recipient};});
  const ids=new Set(participants.map(function(p){return p.id;}));
  const rosterChanged=!!result&&(result.pairs.length!==participants.length||result.pairs.some(function(p){return !ids.has(p.giver.id);}));
  return {participants:participants,result:result,rosterChanged:rosterChanged,redrawSupported:true};
}
function makePairs_(participants) {
  // Sattolo's shuffle makes one random cycle: each person gives once and receives once, never to themselves.
  const recipients=participants.slice();
  for(let i=recipients.length-1;i>0;i--){
    const j=Math.floor(Math.random()*i);const swap=recipients[i];recipients[i]=recipients[j];recipients[j]=swap;
  }
  return participants.map(function(giver,i){return {giver:giver,recipient:recipients[i]};});
}
function draw_() {
  return withLock_(function(){
    const state=drawingState_();
    // A retry, reload or concurrent click always reuses the saved result.
    if(state.result)return reply_(state);
    if(state.participants.length<2)return reply_({error:'至少需要兩個成功提交線索的匿名名字才能抽籤。'},400);
    const result=saveDrawing_(state.participants,Utilities.getUuid());
    return reply_({participants:state.participants,result:result,rosterChanged:false,redrawSupported:true});
  });
}
function redraw_(body) {
  if(!validId_(body.id)||!validId_(body.previousDrawId)||body.id===body.previousDrawId)return reply_({error:'無效的重抽要求，請重新讀取結果。'},400);
  return withLock_(function(){
    const state=drawingState_();
    if(state.result&&state.result.id===body.id)return reply_(state);
    const history=book_().getSheetByName(DRAWINGS);
    if(history&&findRow_(history,body.id))return reply_({error:'這次重抽已有後續結果，請先重新讀取最新結果。'},409);
    if(!state.result||state.result.id!==body.previousDrawId)return reply_({error:'抽籤結果已變動，請先重新讀取結果，再決定是否重抽。'},409);
    if(state.participants.length<2)return reply_({error:'至少需要兩個成功提交線索的匿名名字才能重新抽籤。'},400);
    const result=saveDrawing_(state.participants,body.id);
    return reply_({participants:state.participants,result:result,rosterChanged:false,redrawSupported:true});
  });
}
function saveDrawing_(participants,id) {
  const pairs=makePairs_(participants);
  if(!validPairs_(pairs))throw new Error('Invalid drawing');
  const result={id:id,createdAt:new Date().toISOString(),pairs:pairs};
  const sheet=drawingSheet_();
  const rows=pairs.map(function(pair){return [result.id,result.createdAt,safeCell_(pair.giver.name),safeCell_(pair.recipient.name),safeCell_(pair.recipient.initials),safeCell_(pair.recipient.adjectives),JSON.stringify({id:result.id,createdAt:result.createdAt,participantCount:pairs.length,pair:pair})];});
  sheet.getRange(sheet.getLastRow()+1,1,rows.length,7).setValues(rows);
  SpreadsheetApp.flush();
  return result;
}

function deleteClue_(body) {
  if(!validId_(body.id))return reply_({error:'無效的線索代碼。'},400);
  return withLock_(function(){
    if(!authorized_(body.adminKey))return reply_({error:'管理密碼已變更，請重新登入。'},401);
    const sheet=book_().getSheetByName(REPLIES);
    compactReplies_();
    const row=findRow_(sheet,body.id);
    if(row){sheet.deleteRow(row);SpreadsheetApp.flush();}
    return reply_({ok:true,deleted:!!row,clues:allReplies_().reverse().slice(0,5000)});
  });
}
function changePassword_(body) {
  const password=body.newPassword;
  if(typeof password!=='string'||password.length<8||password.length>128||password!==password.trim()||/[\r\n\t]/.test(password))return reply_({error:'新密碼請設定為 8～128 個字元，前後不要留空格，也不要換行。'},400);
  return withLock_(function(){
    if(!authorized_(body.adminKey))return reply_({error:'目前管理密碼已變更，請重新登入。'},401);
    const properties=PropertiesService.getScriptProperties();
    const nextHash=hash_(password);
    if(nextHash===properties.getProperty('ADMIN_KEY_HASH'))return reply_({error:'新密碼與目前相同，請換一個新密碼。'},400);
    const book=book_();let settings=book.getSheetByName('主辦人設定');
    if(!settings){settings=book.insertSheet('主辦人設定');settings.appendRow(['項目','內容（這份試算表請保持私人）']);}
    settings.getRange(2,1,1,2).setValues([['網站管理密碼',safeCell_(password)]]);
    SpreadsheetApp.flush();
    properties.setProperty('ADMIN_KEY_HASH',nextHash);
    return reply_({ok:true});
  });
}
