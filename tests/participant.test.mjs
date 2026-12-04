import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync(new URL('../src/participant.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function instance(storage){const context={exports:{},crypto:webcrypto,localStorage:storage};vm.createContext(context);vm.runInContext(source,context);return context.exports;}
function storage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
test('new browsers store an identity before allocation and retain the server name across reloads',()=>{
 const local=storage();const client=instance(local);const first=client.getParticipant();
 assert.equal(first.persistent,true);assert.equal(first.profile.name,'');
 assert.equal(instance(local).getParticipant().profile.id,first.profile.id);
 const allocated={id:first.profile.id,name:'宿醉的栗子饅頭・'+first.profile.id.slice(0,8).toUpperCase()};
 client.saveParticipant(allocated);
 assert.equal(instance(local).getParticipant().profile.name,allocated.name);
 assert.notEqual(instance(storage()).getParticipant().profile.id,first.profile.id);
});
test('blocked storage preserves a single in-memory identity and its allocated name',()=>{
 const client=instance({getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}});
 const first=client.getParticipant();assert.equal(first.persistent,false);
 const profile={id:first.profile.id,name:'頭上長香菇的吉伊卡哇・'+first.profile.id.slice(0,8).toUpperCase()};
 assert.equal(client.saveParticipant(profile).persistent,false);
 assert.equal(client.getParticipant().profile.id,first.profile.id);assert.equal(client.getParticipant().profile.name,profile.name);
});
test('pool changes and server collision renames never replace a valid existing identity',()=>{
 const local=storage();const id='12345678-1234-4234-8234-123456789abc';
 for(const name of ['暖暖狐狸','宿醉的栗子饅頭','唱著歌的小八']){
  local.setItem('christmas-gift-clues:participant:v1',JSON.stringify({id,name:name+'・12345678'}));
  const client=instance(local);assert.equal(client.getParticipant().profile.id,id);
  client.saveParticipant({id,name:'頭上長香菇的吉伊卡哇・12345678'});
  assert.equal(instance(local).getParticipant().profile.id,id);
  assert.equal(instance(local).getParticipant().profile.name,'頭上長香菇的吉伊卡哇・12345678');
 }
});
test('invalid server names cannot overwrite the saved identity; visible names contain no code',()=>{
 const client=instance(storage());const first=client.getParticipant().profile;
 assert.throws(()=>client.saveParticipant({id:first.id,name:'<script>'}));
 assert.throws(()=>client.saveParticipant({id:first.id,name:'宿醉的栗子饅頭・XXXXXXXX'}));
 assert.equal(client.getParticipant().profile.id,first.id);
 assert.equal(client.displayParticipantName('頭上長香菇的吉伊卡哇・12345678'),'頭上長香菇的吉伊卡哇');
 assert.equal(client.displayParticipantName('八十公斤的烏薩奇・12345678'),'體重80公斤的烏薩奇');
});
