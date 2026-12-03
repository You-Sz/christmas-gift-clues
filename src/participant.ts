const STORAGE_KEY = "christmas-gift-clues:participant:v1";
// Role-specific story/character references; never cross-combine prefixes.
// Official references: https://www.chiikawaofficial.com/characters
// https://www.anime-chiikawa.jp/ (Hachiware's song); mushroom/hangover examples supplied by the organizer.
const characterNames:Record<string,readonly string[]> = {
 "吉伊卡哇": ["頭上長香菇的", "緊張到哭的", "準備除草考的"],
 "小八": ["唱著獨白的", "努力打氣的", "吐著舌頭的"],
 "烏薩奇": ["大喊呀哈的", "突然烏拉的", "精力用不完的"],
 "莫莫咖": ["拼命裝可愛的", "要求被誇獎的", "甩著大尾巴的"],
 "栗子饅頭": ["宿醉的", "喝完大嘆氣的", "拿著下酒菜的"],
 "海獺師傅": ["討伐榜首的", "吃著甜點的", "教大家討伐的"],
 "獅薩": ["拉麵店打工的", "崇拜師傅的", "努力打工的"],
 "古本屋": ["戴螃蟹髮箍的", "擺攤賣書的", "陪著莫莫咖的"],
};
const characters=Object.keys(characterNames);
function isStoryName(name:string){return characters.some(character=>characterNames[character].some(prefix=>name===prefix+character));}
export type Participant = {id:string;name:string};
let memoryProfile:Participant|undefined;
export function getParticipant():{profile:Participant;persistent:boolean}{
 try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as Participant|null;
  if(stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored.id) && typeof stored.name === "string" && /^[\u3400-\u9fff]{2,10}・[0-9A-F]{8}$/.test(stored.name) && stored.name.endsWith(stored.id.slice(0,8).toUpperCase()) && isStoryName(stored.name.split("・")[0].replace(/風獅爺$/,"獅薩"))) {
   memoryProfile=stored;return {profile:stored,persistent:true};
  }
 }catch{/* Storage may be disabled by browser settings. */}
 if(!memoryProfile){
  const id=crypto.randomUUID();const choices=crypto.getRandomValues(new Uint32Array(2));
  const character=characters[choices[0]%characters.length];const prefixes=characterNames[character];
  memoryProfile={id,name:prefixes[choices[1]%prefixes.length]+character+"・"+id.slice(0,8).toUpperCase()};
 }
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(memoryProfile));return {profile:memoryProfile,persistent:true};}
 catch{return {profile:memoryProfile,persistent:false};}
}

export function displayParticipantName(name:string|undefined):string {
 return (name||"未分配名字（舊回覆）").replace(/・[0-9A-F]{8}$/i,"").replace(/^八十公斤的/,"體重80公斤的").replace(/風獅爺$/,"獅薩");
}
