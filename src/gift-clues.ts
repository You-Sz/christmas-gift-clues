export function validateClues(initials: unknown, adjectives: unknown): string | null {
 if (typeof initials !== "string" || !initials.trim() || initials.length > 40 || !/^[ㄅ-ㄩˊˇˋ˙\s、，,／/・·-]+$/.test(initials) || !/[ㄅ-ㄩ]/.test(initials)) return "請填寫禮物開頭的注音，例如 ㄇ 或 ㄇ ㄎ ㄅ（最多 40 字）。";
 if (typeof adjectives !== "string" || !adjectives.trim()) return "請填寫形容禮物的形容詞。";
 return null;
}
