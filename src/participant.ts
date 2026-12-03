const STORAGE_KEY = "christmas-gift-clues:participant:v1";
const prefixes = ["暖暖", "開心", "閃亮", "軟綿", "甜甜", "慢慢", "星光", "微笑", "雪花", "月光", "元氣", "悠閒", "幸運", "蹦跳", "可可", "棉花"];
const animals = ["小熊", "小鹿", "企鵝", "海豹", "狐狸", "小兔", "松鼠", "貓咪", "水獺", "刺蝟", "熊貓", "小羊", "柴犬", "河馬", "小象", "樹懶"];
export type Participant = {id:string;name:string};
let memoryProfile:Participant|undefined;
export function getParticipant():{profile:Participant;persistent:boolean}{
 try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as Participant|null;
  if(stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored.id) && typeof stored.name === "string" && /^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/.test(stored.name) && stored.name.endsWith(stored.id.slice(0,8).toUpperCase())) {
   memoryProfile=stored;return {profile:stored,persistent:true};
  }
 }catch{/* Storage may be disabled by browser settings. */}
 if(!memoryProfile){
  const id=crypto.randomUUID();const choices=crypto.getRandomValues(new Uint32Array(2));
  memoryProfile={id,name:prefixes[choices[0]%prefixes.length]+animals[choices[1]%animals.length]+"・"+id.slice(0,8).toUpperCase()};
 }
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(memoryProfile));return {profile:memoryProfile,persistent:true};}
 catch{return {profile:memoryProfile,persistent:false};}
}
