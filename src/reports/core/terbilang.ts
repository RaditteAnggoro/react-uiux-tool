import { normalize, type Decimal } from "./decimal.js";

const DIGITS = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan"];
const SCALES = ["", "ribu", "juta", "miliar", "triliun", "kuadriliun"];
const LIMIT = 1000n ** BigInt(SCALES.length);

/** 1 to 999 in words. */
function hundreds(value: number): string {
  const hundred = Math.floor(value / 100), rest = value % 100, unit = rest % 10;
  const words: string[] = [];
  if (hundred) words.push(hundred === 1 ? "seratus" : `${DIGITS[hundred]} ratus`);
  if (rest === 10) words.push("sepuluh");
  else if (rest === 11) words.push("sebelas");
  else if (rest > 11 && rest < 20) words.push(`${DIGITS[unit]} belas`);
  else {
    if (rest >= 20) words.push(`${DIGITS[Math.floor(rest / 10)]} puluh`);
    if (unit) words.push(DIGITS[unit]!);
  }
  return words.join(" ");
}

function wholeWords(value: bigint): string {
  const words: string[] = [];
  for (let scale = SCALES.length - 1; scale >= 0; scale--) {
    const part = Number(value / 1000n ** BigInt(scale) % 1000n);
    if (part) words.push(scale === 1 && part === 1 ? "seribu" : `${hundreds(part)} ${SCALES[scale]}`.trim());
  }
  return words.join(" ") || DIGITS[0]!;
}

/**
 * An amount in Indonesian words, rounded to two decimals. With a unit such as "rupiah"
 * the decimals are read as sen, without one digit by digit after "koma".
 */
export function terbilang(amount: Decimal, unit = ""): string {
  const { units } = normalize(amount, 2);
  const cents = units < 0n ? -units : units;
  const whole = cents / 100n, fraction = Number(cents % 100n);
  if (whole >= LIMIT) throw new Error("TERBILANG expects a number below 1 000 kuadriliun");
  const name = unit.trim();
  const words = [units < 0n ? "minus" : "", wholeWords(whole), name];
  if (fraction && name) words.push(hundreds(fraction), "sen");
  else if (fraction) words.push("koma", ...String(fraction).padStart(2, "0").replace(/0$/, "").split("").map((digit) => DIGITS[Number(digit)]!));
  const text = words.filter(Boolean).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
