export const clean = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\d.,]+/gu, " ")
    .replace(/[,.](?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
