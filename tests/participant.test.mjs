import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync(new URL('../src/participant.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function instance(storage){const context={exports:{},crypto:webcrypto,localStorage:storage};vm.createContext(context);vm.runInContext(source,context);return context.exports.getParticipant;}
function storage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
test('a browser retains its name after repeated visits and reloads; new browsers differ',()=>{
 const local=storage();const get=instance(local);const first=get();
 assert.equal(first.persistent,true);assert.equal(get().profile.name,first.profile.name);
 assert.equal(instance(local)().profile.name,first.profile.name);
 assert.notEqual(instance(storage())().profile.id,first.profile.id);
 assert.match(first.profile.name,/・[0-9A-F]{8}$/);
});
test('blocked storage retains one temporary identity and reports its limitation',()=>{
 const get=instance({getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}});
 assert.equal(get().persistent,false);assert.equal(get().profile.id,get().profile.id);
});

test('old identities migrate once while new story identities persist',()=>{
 const local=storage();
 const old={id:'12345678-1234-4234-8234-123456789abc',name:'暖暖狐狸・12345678'};
 local.setItem('christmas-gift-clues:participant:v1',JSON.stringify(old));
 const updated=instance(local)().profile;
 assert.notEqual(updated.id,old.id);
 assert.notEqual(updated.name,old.name);
 assert.equal(instance(local)().profile.name,updated.name);
 assert.equal(instance(local)().profile.id,updated.id);
 for(let i=0;i<30;i++){
  const profile=instance(storage())().profile;
  assert.match(profile.name,/(吉伊卡哇|小八|烏薩奇|莫莫咖|栗子饅頭|海獺師傅|獅薩|古本屋)・[0-9A-F]{8}$/);
  assert.ok(profile.name.endsWith(profile.id.slice(0,8).toUpperCase()));
 }
});

test('new names fit the deployed backend and gentle names are replaced once',()=>{
 const local=storage();
 const old={id:'12345678-1234-4234-8234-123456789abc',name:'暖暖吉伊卡哇・12345678'};
 local.setItem('christmas-gift-clues:participant:v1',JSON.stringify(old));
 const next=instance(local)().profile;
 assert.notEqual(next.id,old.id);assert.equal(instance(local)().profile.id,next.id);
 for(let i=0;i<200;i++){
  const profile=instance(storage())().profile;
  assert.match(profile.name,/^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/);
 }
 const ctx={exports:{},crypto:webcrypto,localStorage:storage()};vm.createContext(ctx);vm.runInContext(source,ctx);
 assert.equal(ctx.exports.displayParticipantName('八十公斤的烏薩奇・12345678'),'體重80公斤的烏薩奇');
 assert.equal(ctx.exports.displayParticipantName('有三隻腳的古本屋・12345678'),'有三隻腳的古本屋');
});

test('role-specific pairings persist, while mismatched story references are replaced',()=>{
 const local=storage();const id='12345678-1234-4234-8234-123456789abc';
 local.setItem('christmas-gift-clues:participant:v1',JSON.stringify({id,name:'頭上長香菇的吉伊卡哇・12345678'}));
 assert.equal(instance(local)().profile.id,id);
 local.setItem('christmas-gift-clues:participant:v1',JSON.stringify({id,name:'宿醉的吉伊卡哇・12345678'}));
 assert.notEqual(instance(local)().profile.id,id);
 local.setItem('christmas-gift-clues:participant:v1',JSON.stringify({id,name:'宿醉的栗子饅頭・12345678'}));
 assert.equal(instance(local)().profile.id,id);
});
