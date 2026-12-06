/**
 * League starter pack — bundled so the sticker picker and bubbles do not
 * wait on authenticated network fetches for every GIF frame.
 *
 * Keys match backend `stickerKeyFromStorage` (mascot8_<key>.gif).
 * Every emotion has `_f` (female monkey) and `_m` (male elephant).
 * Assets live under src/assets/stickers so Metro always picks up changes.
 */
export const BUNDLED_STICKER_BY_KEY: Record<string, number> = {
  nice_f: require('../../assets/stickers/mascot8_nice_f.gif'),
  nice_m: require('../../assets/stickers/mascot8_nice_m.gif'),
  good_luck_f: require('../../assets/stickers/mascot8_good_luck_f.gif'),
  good_luck_m: require('../../assets/stickers/mascot8_good_luck_m.gif'),
  thanks_f: require('../../assets/stickers/mascot8_thanks_f.gif'),
  thanks_m: require('../../assets/stickers/mascot8_thanks_m.gif'),
  laugh_f: require('../../assets/stickers/mascot8_laugh_f.gif'),
  laugh_m: require('../../assets/stickers/mascot8_laugh_m.gif'),
  cue_f: require('../../assets/stickers/mascot8_cue_f.gif'),
  cue_m: require('../../assets/stickers/mascot8_cue_m.gif'),
  eight_f: require('../../assets/stickers/mascot8_eight_f.gif'),
  eight_m: require('../../assets/stickers/mascot8_eight_m.gif'),
  cheers_f: require('../../assets/stickers/mascot8_cheers_f.gif'),
  cheers_m: require('../../assets/stickers/mascot8_cheers_m.gif'),
  wow_f: require('../../assets/stickers/mascot8_wow_f.gif'),
  wow_m: require('../../assets/stickers/mascot8_wow_m.gif'),
  sorry_f: require('../../assets/stickers/mascot8_sorry_f.gif'),
  sorry_m: require('../../assets/stickers/mascot8_sorry_m.gif'),
  ok_f: require('../../assets/stickers/mascot8_ok_f.gif'),
  ok_m: require('../../assets/stickers/mascot8_ok_m.gif'),
  night_f: require('../../assets/stickers/mascot8_night_f.gif'),
  night_m: require('../../assets/stickers/mascot8_night_m.gif'),
  fight_f: require('../../assets/stickers/mascot8_fight_f.gif'),
  fight_m: require('../../assets/stickers/mascot8_fight_m.gif'),
}

/** Fallback for older messages that only have a label (prefer female art). */
const BUNDLED_STICKER_BY_LABEL: Record<string, number> = {
  Nice: BUNDLED_STICKER_BY_KEY.nice_f,
  'Good luck': BUNDLED_STICKER_BY_KEY.good_luck_f,
  Thanks: BUNDLED_STICKER_BY_KEY.thanks_f,
  Laugh: BUNDLED_STICKER_BY_KEY.laugh_f,
  'Nice shot': BUNDLED_STICKER_BY_KEY.cue_f,
  Eight: BUNDLED_STICKER_BY_KEY.eight_f,
  Cheers: BUNDLED_STICKER_BY_KEY.cheers_f,
  Wow: BUNDLED_STICKER_BY_KEY.wow_f,
  Sorry: BUNDLED_STICKER_BY_KEY.sorry_f,
  OK: BUNDLED_STICKER_BY_KEY.ok_f,
  Night: BUNDLED_STICKER_BY_KEY.night_f,
  "Let's go": BUNDLED_STICKER_BY_KEY.fight_f,
}

export function resolveBundledSticker(opts: {
  key?: string | null
  label?: string | null
}): number | null {
  const key = String(opts.key || '')
    .trim()
    .toLowerCase()
  if (key && BUNDLED_STICKER_BY_KEY[key] != null) {
    return BUNDLED_STICKER_BY_KEY[key]
  }
  // Legacy single-gender keys from older packs.
  if (key && BUNDLED_STICKER_BY_KEY[`${key}_f`] != null) {
    return BUNDLED_STICKER_BY_KEY[`${key}_f`]
  }
  const label = String(opts.label || '').trim()
  if (label && BUNDLED_STICKER_BY_LABEL[label] != null) {
    return BUNDLED_STICKER_BY_LABEL[label]
  }
  const labelLower = label.toLowerCase()
  for (const [name, asset] of Object.entries(BUNDLED_STICKER_BY_LABEL)) {
    if (name.toLowerCase() === labelLower) return asset
  }
  return null
}
