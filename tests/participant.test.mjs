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

test('old animal identities migrate once while Chiikawa identities persist',()=>{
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
  assert.match(profile.name,/(吉伊卡哇|小八|烏薩奇|莫莫咖|栗子饅頭|海獺師傅|風獅爺|古本屋)・[0-9A-F]{8}$/);
  assert.ok(profile.name.endsWith(profile.id.slice(0,8).toUpperCase()));
 }
});
