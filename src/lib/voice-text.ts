/* ------------------------------------------------------------------ *
 * Voice text preparation (server-side).
 *
 * The real TTS engine speaks English well but glitches into nonsense
 * syllables ("ka ka ka ta ta ta…") when it is fed Bengali script, and
 * mispronounces money ("BDT 164,999" → "B D T…"). Every text we send
 * to /api/voice/speak goes through `analyseVoiceText()` first, and texts
 * that are mostly Bangla are flagged so the client can fall back to the
 * browser's Bangla speechSynthesis voice.
 * ------------------------------------------------------------------ */

/** Bengali Unicode block (U+0980–U+09FF), excluding ZWJ/ZWNJ joiners. */
const BANGLA_RE = /[\u0980-\u09FF]/g

/** Share of Bangla letters above which server TTS would garble the text
 *  (a stray Bangla word inside English is stripped instead). */
const BANGLA_REFUSE_RATIO = 0.35

export interface VoiceTextAnalysis {
  /** Cleaned, speakable text safe to hand to the TTS engine. */
  text: string
  /** True when the source contains enough Bangla that server TTS would garble it. */
  bangla: boolean
}

/* Symbols that read wrong (or crash the engine) → spoken equivalents. */
const SYMBOL_MAP: [RegExp, string][] = [
  [/→|=>/g, ' to '],
  [/←|<=/g, ' from '],
  [/·/g, ', '],
  [/—|–/g, ', '],
  [/✓|✔/g, ' yes, '],
  [/✗|✘/g, ' no, '],
  [/⌘/g, ' command '],
  [/\u200b-\u200f\u202a-\u202e\ufeff/g, ''], // zero-width / bidi control chars
]

/* Currency forms → natural spoken money (never capture a trailing period). */
const CURRENCY_MAP: [RegExp, string][] = [
  [/৳\s*([\d,]+(?:\.\d+)?)/g, '$1 taka'],
  [/\bBDT\s*([\d,]+(?:\.\d+)?)/gi, '$1 taka'],
  [/\btaka\s*([\d,]+(?:\.\d+)?)/gi, '$1 taka'],
  [/\$\s*([\d,]+(?:\.\d+)?)/g, '$1 dollars'],
  [/€\s*([\d,]+(?:\.\d+)?)/g, '$1 euros'],
  [/£\s*([\d,]+(?:\.\d+)?)/g, '$1 pounds'],
  [/৳|\bBDT\b/gi, ' taka '],
  [/\$|€|£/g, ' '],
]

/** Units the engine letter-spells ("256GB" → "G B") unless expanded. */
const UNIT_MAP: [RegExp, string][] = [
  [/(\d)\s*GB\b/g, '$1 gigabytes '],
  [/(\d)\s*TB\b/g, '$1 terabytes '],
  [/(\d)\s*MB\b/g, '$1 megabytes '],
  [/(\d)\s*W\b/g, '$1 watt '],
  [/(\d)\s*mAh\b/gi, '$1 milliamp hour '],
  [/(\d)\s*Hz\b/g, '$1 hertz '],
  [/(\d)\s*MP\b/g, '$1 megapixel '],
  [/(\d)\s*AMOLED\b/g, '$1 AMOLED '],
]

/**
 * Turn an arbitrary chat reply (markdown, emoji, prices, mixed scripts)
 * into clean, speakable text for the TTS engine.
 */
export function speakable(raw: string): string {
  let t = (raw || '').slice(0, 2000)

  // 1. Markdown / code / links — never spoken
  t = t.replace(/```[\s\S]*?```/g, ' ')
  t = t.replace(/`([^`]*)`/g, '$1')
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  t = t.replace(/[*#`_~>|]+/g, ' ')

  // 2. URLs — spoken as "link"
  t = t.replace(/https?:\/\/\S+/g, ' link. ')

  // 3. Emoji & pictographs — strip (the engine garbles them)
  t = t.replace(
    /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu,
    ' ',
  )

  // 4. Symbols → words
  for (const [re, rep] of SYMBOL_MAP) t = t.replace(re, rep)

  // 5. Money → natural amounts ("৳18,999" / "BDT 18,999" → "18,999 taka")
  for (const [re, rep] of CURRENCY_MAP) t = t.replace(re, rep)

  // 6. Units → spoken words ("256GB" → "256 gigabytes")
  for (const [re, rep] of UNIT_MAP) t = t.replace(re, rep)

  // 7. Bangla digits → ASCII (keeps numbers readable in English fallback)
  const bnDigits = '০১২৩৪৫৬৭৮৯'
  t = t.replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)))

  // 8. Collapse glitchy letter repeats ("aaaah" → "aah") — never digits:
  //     money like 164,999 must keep every figure.
  t = t.replace(/(\p{L})\1{2,}/gu, '$1$1')
  t = t.replace(/([!?])\1+/g, '$1')
  t = t.replace(/([.,])\s*\1+/g, '$1')

  // 9. Whitespace + punctuation hygiene
  t = t.replace(/\r/g, ' ')
  t = t.replace(/\n+/g, '. ')
  t = t.replace(/\s{2,}/g, ' ')
  t = t.replace(/\s+([,.!?])/g, '$1')
  t = t.replace(/,{2,}/g, ',')

  return t.trim().slice(0, 950)
}

/**
 * Analyse a raw reply: strip stray Bangla for the English engine and flag
 * Bangla-heavy texts (server TTS would garble them → browser voice).
 */
export function analyseVoiceText(raw: string): VoiceTextAnalysis {
  const letters = (raw || '').match(/\p{L}/gu)?.length ?? 0
  const banglaLetters = (raw || '').match(BANGLA_RE)?.length ?? 0
  const bangla = letters > 0 && banglaLetters / letters >= BANGLA_REFUSE_RATIO
  const text = speakable(raw)
    .replace(/[\u0980-\u09FF\u0964\u0965]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return { text, bangla }
}
