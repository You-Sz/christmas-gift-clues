const STORAGE_KEY = "christmas-gift-clues:participant:v1";
const prefixes = ["暖暖", "開心", "閃亮", "軟綿", "甜甜", "慢慢", "星光", "微笑", "雪花", "月光", "元氣", "悠閒", "幸運", "蹦跳", "可可", "棉花"];
const characters = ["吉伊卡哇", "小八", "烏薩奇", "莫莫咖", "栗子饅頭", "海獺師傅", "風獅爺", "古本屋"];
export type Participant = {id:string;name:string};
let memoryProfile:Participant|undefined;
export function getParticipant():{profile:Participant;persistent:boolean}{
 try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as Participant|null;
  if(stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored.id) && typeof stored.name === "string" && /^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/.test(stored.name) && stored.name.endsWith(stored.id.slice(0,8).toUpperCase()) && characters.some(character=>stored.name.split("・")[0].endsWith(character))) {
   memoryProfile=stored;return {profile:stored,persistent:true};
  }
 }catch{/* Storage may be disabled by browser settings. */}
 if(!memoryProfile){
  const id=crypto.randomUUID();const choices=crypto.getRandomValues(new Uint32Array(2));
  memoryProfile={id,name:prefixes[choices[0]%prefixes.length]+characters[choices[1]%characters.length]+"・"+id.slice(0,8).toUpperCase()};
 }
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(memoryProfile));return {profile:memoryProfile,persistent:true};}
 catch{return {profile:memoryProfile,persistent:false};}
}

export function displayParticipantName(name:string|undefined):string {
 return (name||"未分配名字（舊回覆）").replace(/・[0-9A-F]{8}$/i,"");
}
