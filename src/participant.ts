const STORAGE_KEY = "christmas-gift-clues:participant:v1";
export type Participant = {id:string;name:string};
let memoryProfile:Participant|undefined;
const validId=(id:unknown):id is string=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
export function saveParticipant(profile:Participant):{profile:Participant;persistent:boolean}{
 if(!validId(profile.id)||typeof profile.name!=="string"||(profile.name!==""&&(!/^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/.test(profile.name)||!profile.name.endsWith(profile.id.slice(0,8).toUpperCase()))))throw new Error("名字資料無效，請重試連線。");
 memoryProfile=profile;
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(profile));return {profile,persistent:true};}
 catch{return {profile,persistent:false};}
}
export function getParticipant():{profile:Participant;persistent:boolean}{
 try{
  const stored=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null") as Participant|null;
  // The server owns name allocation. Never discard a valid identity when the name pool changes.
  if(stored&&validId(stored.id)&&typeof stored.name==="string")return saveParticipant(stored);
 }catch{/* Storage may be disabled. Keep the in-memory identity for this visit. */}
 return saveParticipant(memoryProfile??{id:crypto.randomUUID(),name:""});
}
export function displayParticipantName(name:string|undefined):string {
 return (name||"未分配名字（舊回覆）").replace(/・[0-9A-F]{8}$/i,"").replace(/^八十公斤的/,"體重80公斤的").replace(/風獅爺$/,"獅薩");
}
