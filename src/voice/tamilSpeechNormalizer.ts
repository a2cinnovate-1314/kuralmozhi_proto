import type { LanguageCode } from '../types/business';

const ONES = [
  '',
  'ஒன்று',
  'இரண்டு',
  'மூன்று',
  'நான்கு',
  'ஐந்து',
  'ஆறு',
  'ஏழு',
  'எட்டு',
  'ஒன்பது',
];

const TEENS = [
  'பத்து',
  'பதினொன்று',
  'பன்னிரண்டு',
  'பதிமூன்று',
  'பதினான்கு',
  'பதினைந்து',
  'பதினாறு',
  'பதினேழு',
  'பதினெட்டு',
  'பத்தொன்பது',
];

const TENS_EXACT = [
  '',
  'பத்து',
  'இருபது',
  'முப்பது',
  'நாற்பது',
  'ஐம்பது',
  'அறுபது',
  'எழுபது',
  'எண்பது',
  'தொண்ணூறு',
];

const TENS_PREFIX = [
  '',
  '',
  'இருபத்து',
  'முப்பத்து',
  'நாற்பத்து',
  'ஐம்பத்து',
  'அறுபத்து',
  'எழுபத்து',
  'எண்பத்து',
  'தொண்ணூற்று',
];

const HUNDREDS_EXACT = [
  '',
  'நூறு',
  'இருநூறு',
  'முன்னூறு',
  'நானூறு',
  'ஐநூறு',
  'அறுநூறு',
  'எழுநூறு',
  'எண்ணூறு',
  'தொள்ளாயிரம்',
];

const HUNDREDS_PREFIX = [
  '',
  'நூற்று',
  'இருநூற்று',
  'முன்னூற்று',
  'நானூற்று',
  'ஐநூற்று',
  'அறுநூற்று',
  'எழுநூற்று',
  'எண்ணூற்று',
  'தொள்ளாயிரத்து',
];

const THOUSAND_PREFIX: Record<number, string> = {
  1: 'ஆயிரத்து',
  2: 'இரண்டாயிரத்து',
  3: 'மூவாயிரத்து',
  4: 'நான்காயிரத்து',
  5: 'ஐந்தாயிரத்து',
  6: 'ஆறாயிரத்து',
  7: 'ஏழாயிரத்து',
  8: 'எட்டாயிரத்து',
  9: 'ஒன்பதாயிரத்து',
};

const THOUSAND_EXACT: Record<number, string> = {
  1: 'ஆயிரம்',
  2: 'இரண்டாயிரம்',
  3: 'மூவாயிரம்',
  4: 'நான்காயிரம்',
  5: 'ஐந்தாயிரம்',
  6: 'ஆறாயிரம்',
  7: 'ஏழாயிரம்',
  8: 'எட்டாயிரம்',
  9: 'ஒன்பதாயிரம்',
};

function twoDigitsToTamil(n: number): string {
  if (n <= 0) return '';
  if (n < 10) return ONES[n];
  if (n < 20) return TEENS[n - 10];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? TENS_EXACT[t] : `${TENS_PREFIX[t]} ${ONES[o]}`;
}

function threeDigitsToTamil(n: number): string {
  if (n <= 0) return '';
  if (n < 100) return twoDigitsToTamil(n);
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return rem === 0 ? HUNDREDS_EXACT[h] : `${HUNDREDS_PREFIX[h]} ${twoDigitsToTamil(rem)}`;
}

/**
 * Converts a non-negative integer into natural spoken Tamil words
 * using the Indian numbering system (ஆயிரம், லட்சம், கோடி).
 */
export function numberToTamilWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'பூஜ்யம்';

  const parts: string[] = [];
  const crores = Math.floor(n / 10000000);
  let rem = n % 10000000;
  if (crores > 0) {
    parts.push(`${twoDigitsToTamil(crores)} ${rem > 0 ? 'கோடியே' : 'கோடி'}`);
  }

  const lakhs = Math.floor(rem / 100000);
  rem = rem % 100000;
  if (lakhs > 0) {
    parts.push(`${twoDigitsToTamil(lakhs)} ${rem > 0 ? 'லட்சத்து' : 'லட்சம்'}`);
  }

  const thousands = Math.floor(rem / 1000);
  rem = rem % 1000;
  if (thousands > 0) {
    if (thousands <= 9) {
      parts.push(rem > 0 ? THOUSAND_PREFIX[thousands] : THOUSAND_EXACT[thousands]);
    } else {
      parts.push(`${twoDigitsToTamil(thousands)} ${rem > 0 ? 'ஆயிரத்து' : 'ஆயிரம்'}`);
    }
  }

  if (rem > 0) {
    parts.push(threeDigitsToTamil(rem));
  }

  return parts.join(' ').trim();
}

export function currencyToTamilSpeech(amountValue: number): string {
  const negPrefix = amountValue < 0 ? 'மைனஸ் ' : '';
  const abs = Math.abs(amountValue);
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);
  if (paise > 0) {
    return `${negPrefix}${numberToTamilWords(rupees)} ரூபாய் ${numberToTamilWords(paise)} பைசா`;
  }
  return `${negPrefix}${numberToTamilWords(rupees)} ரூபாய்`;
}

const TANGLISH_TO_TAMIL_SPEECH_MAP: Array<[RegExp, string]> = [
  [/\bvanakkam\b/gi, 'வணக்கம்'],
  [/\bsollunga\b/gi, 'சொல்லுங்க'],
  [/\banna\b/gi, 'அண்ணா'],
  [/\bnaan\b/gi, 'நான்'],
  [/\bkural\s*mozhi\b/gi, 'குரல்மொழி'],
  [/\binniku\b/gi, 'இன்னைக்கு'],
  [/\bnethu\b/gi, 'நேத்து'],
  [/\bnethu vida\b/gi, 'நேத்த விட'],
  [/\bungaloda\b/gi, 'உங்களோட'],
  [/\bunga\b/gi, 'உங்க'],
  [/\benna\b/gi, 'என்ன'],
  [/\bvenum\b/gi, 'வேணும்'],
  [/\bevlo\b/gi, 'எவ்வளவு'],
  [/\bmotha\b/gi, 'மொத்த'],
  [/\btotal\b/gi, 'மொத்த'],
  [/\bsales\b/gi, 'சேல்ஸ்'],
  [/\badhigam\b/gi, 'அதிகமா இருக்கு'],
  [/\badhigama\b/gi, 'அதிகமா'],
  [/\bkammi\b/gi, 'கம்மியா இருக்கு'],
  [/\baama\b|\baamanga\b/gi, 'ஆமாங்க'],
  [/\bseri\b|\bseringa\b/gi, 'சரிங்க'],
  [/\bpanniten\b/gi, 'பண்ணிட்டேன்'],
  [/\bpannalama\b/gi, 'பண்ணலாமா'],
  [/\badd panniten\b/gi, 'சேர்த்துட்டேன்'],
  [/\brecord panniten\b/gi, 'பதிவு பண்ணிட்டேன்'],
  [/\bconfirm panniten\b/gi, 'உறுதி பண்ணிட்டேன்'],
  [/\bopen panniten\b/gi, 'திறந்துட்டேன்'],
  [/\btransport\b/gi, 'டிரான்ஸ்போர்ட்'],
  [/\bexpense\b|\bexpenses\b/gi, 'செலவு'],
  [/\bbill\b/gi, 'பில்'],
  [/\bbills\b/gi, 'பில்கள்'],
  [/\bstock\b/gi, 'ஸ்டாக்'],
  [/\bbalance\b/gi, 'பேலன்ஸ்'],
  [/\bpending\b/gi, 'பாக்கி'],
  [/\bmeedhi\b/gi, 'மீதி'],
  [/\bpayment\b/gi, 'பேமெண்ட்'],
  [/\breceived\b/gi, 'வரவு'],
  [/\bkitta\b/gi, 'கிட்ட'],
  [/\bprice\b/gi, 'விலை'],
  [/\bprofit\b/gi, 'லாபம்'],
  [/\bincome\b/gi, 'வருமானம்'],
  [/\brice\b|\barisi\b/gi, 'அரிசி'],
  [/\bsugar\b|\bsarkarai\b|\bcheeni\b/gi, 'சர்க்கரை'],
  [/\bcooking oil\b|\boil\b|\bennai\b/gi, 'சமையல் எண்ணெய்'],
  [/\bwheat flour\b/gi, 'கோதுமை மாவு'],
  [/\btea powder\b/gi, 'டீ தூள்'],
  [/\bsoap\b/gi, 'சோப்பு'],
  [/\bkilo\b|\bkg\b/gi, 'கிலோ'],
  [/\blitre\b|\bltr\b/gi, 'லிட்டர்'],
  [/\bpacket\b/gi, 'பாக்கெட்'],
  [/\birukku\b/gi, 'இருக்கு'],
  [/\bvera\b/gi, 'வேற'],
  [/\bedhavadhu\b/gi, 'ஏதாவது'],
  [/\bhelp\b/gi, 'உதவி'],
  [/\bapproximate-ah\b/gi, 'தோராயமாக'],
  [/\bpercent\b/gi, 'சதவீதம்'],
  [/\bincrease aagirukku\b/gi, 'அதிகரிச்சிருக்கு'],
  [/\bdecrease aagirukku\b/gi, 'குறைஞ்சிருக்கு'],
  [/\brupees\b/gi, 'ரூபாய்'],
  [/\bGST\b/g, 'ஜிஎஸ்டி'],
  [/\bUPI\b/g, 'யுபிஐ'],
  [/\bHSN\b/g, 'எச்எஸ்என்'],
  [/\bSAC\b/g, 'எஸ்ஏசி'],
  [/\bCOGS\b/g, 'சிஓஜிஎஸ்'],
];

/**
 * Prepares text for natural neural voice playback:
 * - For Tamil (`ta`) or Tanglish (`tanglish`) using `ta-IN-PallaviNeural`:
 *   Converts ₹ currency into Tamil words (e.g. ₹8,500 -> எட்டாயிரத்து ஐநூறு ரூபாய்),
 *   normalizes percentages/units/abbreviations, and converts Tanglish into natural Tamil script.
 * - For English (`en`) using `en-IN-NeerjaNeural`:
 *   Normalizes ₹ currency, abbreviations, and clause pauses cleanly.
 */
export function normalizeForNeuralTTS(text: string, language: LanguageCode): string {
  if (language === 'en') {
    return text
      .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, '$1 rupees')
      .replace(/%/g, ' percent')
      .replace(/\s*·\s*/g, ', ')
      .replace(/\s*\|\s*/g, ', ')
      .replace(/\bDr\b/g, 'Debit')
      .replace(/\bCr\b/g, 'Credit')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Replace ₹ amounts with full spoken Tamil currency words
  let out = text.replace(/-?₹\s?([\d,]+(?:\.\d+)?)/g, (full, rawNum: string) => {
    const clean = Number(rawNum.replace(/,/g, ''));
    if (!Number.isFinite(clean)) return full;
    const signed = full.trim().startsWith('-') ? -clean : clean;
    return currencyToTamilSpeech(signed);
  });

  // Replace standalone percentages (e.g. 18.06% -> பதினெட்டு புள்ளி பூஜ்யம் ஆறு சதவீதம்)
  out = out.replace(/(\d+(?:\.\d+)?)\s*%/g, (_, rawPct: string) => {
    const [intPart, decPart] = rawPct.split('.');
    const intWords = numberToTamilWords(Number(intPart));
    if (!decPart) return `${intWords} சதவீதம்`;
    const decWords = decPart
      .split('')
      .map((d) => numberToTamilWords(Number(d)))
      .join(' ');
    return `${intWords} புள்ளி ${decWords} சதவீதம்`;
  });

  // Replace YYYY-MM-DD dates with clearer spoken spacing
  out = out.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');

  // Convert Romanized Tamil / Tanglish words into Tamil script
  for (const [pattern, tamil] of TANGLISH_TO_TAMIL_SPEECH_MAP) {
    out = out.replace(pattern, tamil);
  }

  // Convert remaining small standalone integers (quantities/counts) into Tamil words
  out = out.replace(/\b(\d{1,5})\b/g, (m) => {
    const n = Number(m);
    if (!Number.isFinite(n) || n > 99999) return m;
    return numberToTamilWords(n);
  });

  out = out
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}
