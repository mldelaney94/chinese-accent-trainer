// Phoneme inventory for the articulation page. Each phoneme is a sequence of frames (poses
// from vocal-tract.js SHAPES plus airflow/voicing), notes, TTS example words, and `q`: a regex
// on toneless pinyin (ü spelled out, also after j/q/x/y) for finding anchor clips in the corpus.
// `key` is the frame that best shows the articulation; it is what "compare" overlays.

const base = { round: 0, close: 0, jaw: 2, velum: 0, voice: false, air: 'none' };
const f = (o) => ({ ...base, ...o });
const rest = () => f({ label: 'rest', shape: 'rest', dur: 600, note: 'Relaxed: tongue tip resting behind the lower front teeth.' });

function affricate({ closed, fric, vowel, at, asp, round = 0, vRound = round, notes }) {
  return [
    rest(),
    f({ label: 'closure', shape: closed, round, at, air: 'hold', dur: 900, note: notes[0] }),
    f({ label: asp ? 'release + puff' : 'release', shape: fric, round, at, air: asp ? 'asp' : 'fric', dur: asp ? 750 : 320, trans: 70, note: notes[1] }),
    f({ label: 'vowel', shape: vowel, round: vRound, voice: true, air: 'flow', dur: 1100, note: notes[2] }),
  ];
}

function fricative({ shape, vowel, at, round = 0, vRound = round, notes }) {
  return [
    rest(),
    f({ label: 'hiss', shape, round, at, air: 'fric', dur: 1300, note: notes[0] }),
    f({ label: 'vowel', shape: vowel, round: vRound, voice: true, air: 'flow', dur: 1100, note: notes[1] }),
  ];
}

function stop({ shape = 'rest', close = 0, at, asp, notes }) {
  return [
    rest(),
    f({ label: 'closure', shape, close, at, air: 'hold', dur: 850, note: notes[0] }),
    f({ label: asp ? 'release + puff' : 'release', shape: 'rest', at, air: asp ? 'asp' : 'burst', dur: asp ? 700 : 240, trans: 60, note: notes[1] }),
    f({ label: 'vowel (a)', shape: 'aFront', jaw: 12, voice: true, air: 'flow', dur: 1000, note: notes[2] }),
  ];
}

const UNASP = 'Aspiration, not voicing, is the contrast: b d g and p t k are all voiceless in Mandarin.';

export const GROUPS = [
  { id: 'retroflex', title: 'retroflex · zh ch sh r' },
  { id: 'dental', title: 'dental · z c s' },
  { id: 'palatal', title: 'alveolo-palatal · j q x' },
  { id: 'stops', title: 'aspiration · b p d t g k' },
  { id: 'vowels', title: 'vowels · ü e' },
  { id: 'other', title: 'h · -n · -ng' },
];

// ghost overlays that are not Mandarin phonemes of their own
export const COMPARE = {
  'en-sh': { label: 'English sh (ship)', shape: 'enSh', round: 0.8 },
  'en-ch': { label: 'English ch (church)', shape: 'enShClosed', round: 0.7 },
  'en-j': { label: 'English j (jump)', shape: 'enShClosed', round: 0.7 },
  'en-r': { label: 'English r (red)', shape: 'enR', round: 0.7 },
  'en-h': { label: 'English h (hat)', shape: 'rest' },
  i: { label: 'i (衣 yī)', shape: 'i', round: -0.6 },
  u: { label: 'u (乌 wū)', shape: 'u', round: 0.9 },
};

export const PHONEMES = [
  // ---------------- retroflex ----------------
  {
    id: 'zh', group: 'retroflex', py: 'zh', ipa: 'ʈʂ', desc: 'voiceless · unaspirated · retroflex affricate', key: 1,
    frames: affricate({
      closed: 'retroClosed', fric: 'retroFric', vowel: 'retroApprox', at: [133, 139],
      notes: [
        'Tongue tip seals against the roof just behind the gum ridge. Body low, hollow behind the tip. Pressure builds; no voice yet.',
        'Tip lets go into a short sh-like hiss. No puff of breath.',
        'zhi: voice starts at once. The "i" is not ee: the tongue stays in the zh posture and the voice buzzes through it.',
      ],
    }),
    how: [
      'Raise the tongue tip to the roof just behind the gum ridge: further back than English t, but not curled over backwards.',
      'Keep the tongue body low, with a slight hollow behind the tip. Lips relaxed, not pushed forward.',
      'Release into a short hiss with no breath puff: a hand in front of the mouth should feel almost nothing.',
      'In zhi, hold the posture and let the voice buzz; never "jee".',
    ],
    mistakes: [
      'English j (jump): voiced, made with the tongue blade rather than the tip, lips pushed out.',
      'Hearing zh as "voiced". It is voiceless; it only lacks the puff that ch has.',
      'zhi said as "jee" or "jih".',
    ],
    compare: ['en-j', 'z', 'j'],
    words: [['中国', 'zhōngguó'], ['知道', 'zhīdào'], ['这', 'zhè'], ['政治', 'zhèngzhì']],
    contrast: [['知', 'zhī'], ['资', 'zī'], ['鸡', 'jī']],
    q: '^zh',
  },
  {
    id: 'ch', group: 'retroflex', py: 'ch', ipa: 'ʈʂʰ', desc: 'voiceless · aspirated · retroflex affricate', key: 1,
    frames: affricate({
      closed: 'retroClosed', fric: 'retroFric', vowel: 'retroApprox', at: [133, 139], asp: true,
      notes: [
        'Same seal as zh: tip just behind the gum ridge, body low.',
        'Release with a hiss followed by a strong puff of breath. The voice waits.',
        'chi: the vowel keeps the retroflex posture.',
      ],
    }),
    how: [
      'Make the zh closure: tip just behind the gum ridge, body low and hollow.',
      'Release with force: hiss, then a clear burst of breath before the vowel. A tissue in front of the lips should flutter.',
      'Voice comes late. In chi the tongue does not move to ee.',
    ],
    mistakes: [
      'English ch (church): blade instead of tip, lips rounded, and less breath than Mandarin wants.',
      'Too little aspiration, so a native ear hears zh.',
    ],
    compare: ['en-ch', 'c', 'q'],
    words: [['吃', 'chī'], ['出', 'chū'], ['长城', 'chángchéng'], ['车', 'chē']],
    contrast: [['吃', 'chī'], ['次', 'cì'], ['七', 'qī']],
    q: '^ch',
  },
  {
    id: 'sh', group: 'retroflex', py: 'sh', ipa: 'ʂ', desc: 'voiceless · retroflex fricative', key: 1,
    frames: fricative({
      shape: 'retroFric', vowel: 'retroApprox', at: [133, 139],
      notes: [
        'Tip raised toward the roof behind the gum ridge, a narrow gap left open. Steady hiss, darker and hollower than s.',
        'shi: voice on, tongue stays put. Not "shee".',
      ],
    }),
    how: [
      'Raise the tip toward the area just behind the gum ridge and leave a narrow gap.',
      'Body low with a hollow behind the tip. Lips neutral; light rounding only before u or o.',
      'Blow a steady hiss. It sounds darker than s and hollower than English sh.',
    ],
    mistakes: [
      'English sh (ship) uses the blade and protruded lips. It falls between Mandarin sh and x, so it is heard as either.',
      'Mixing up shi and xi. In xi the tip is down and the lips spread; in shi the tip is up.',
    ],
    compare: ['en-sh', 'x', 's'],
    words: [['是', 'shì'], ['上', 'shàng'], ['时候', 'shíhou'], ['说', 'shuō']],
    contrast: [['是', 'shì'], ['四', 'sì'], ['戏', 'xì']],
    q: '^sh',
  },
  {
    id: 'r', group: 'retroflex', py: 'r', ipa: 'ʐ ~ ɻ', desc: 'voiced · retroflex approximant / light fricative', key: 1,
    frames: [
      rest(),
      f({ label: 'r', shape: 'retroApprox', at: [134, 141], voice: true, air: 'flow', dur: 1400,
          note: 'sh position with the gap opened slightly, voice on. Lips unrounded. A smooth, faintly buzzy hum.' }),
      f({ label: 'vowel (e)', shape: 'e', jaw: 5, round: -0.3, voice: true, air: 'flow', dur: 1000,
          note: 'rè: the tongue leaves the retroflex posture for the vowel. In rì it would simply stay.' }),
    ],
    how: [
      'Start from sh: tip up behind the gum ridge, body low.',
      'Open the gap a little and turn the voice on. You want a smooth hum with at most a faint buzz.',
      'Keep the lips flat. In 日 rì the tongue holds this posture for the whole syllable.',
    ],
    mistakes: [
      'English r: bunched tongue body, tip pulled back, lips rounded. 人 rén comes out as "wren".',
      'The zh of "measure": blade instead of tip, lips rounded, too much friction.',
      'Over-buzzing. Broadcast r is usually nearer a smooth approximant than a voiced sh.',
    ],
    compare: ['en-r', 'sh'],
    words: [['日', 'rì'], ['人', 'rén'], ['热', 'rè'], ['然后', 'ránhòu']],
    contrast: [['热', 'rè'], ['乐', 'lè'], ['社', 'shè']],
    q: '^r',
  },

  // ---------------- dental ----------------
  {
    id: 'z', group: 'dental', py: 'z', ipa: 'ts', desc: 'voiceless · unaspirated · dental affricate', key: 1,
    frames: affricate({
      closed: 'dentClosed', fric: 'dentFric', vowel: 'dentApprox', at: [114, 148], round: -0.3,
      notes: [
        'Tip and blade seal against the back of the upper front teeth and the front of the gum ridge.',
        'Release into a short, sharp s. No puff.',
        'zi: voice buzzes through the s posture. Not "zee", not "zuh".',
      ],
    }),
    how: [
      'Seal the tip and blade against the back of the upper front teeth.',
      'Release into a short s with no breath: the "ts" at the end of "cats".',
      'In zi the vowel is a buzz in the s position.',
    ],
    mistakes: [
      'Reading it as English z, which is a voiced fricative (zoo).',
      'zi as "dzuh" or "zee".',
    ],
    compare: ['zh', 'j'],
    words: [['字', 'zì'], ['在', 'zài'], ['走', 'zǒu'], ['总', 'zǒng']],
    contrast: [['资', 'zī'], ['知', 'zhī'], ['鸡', 'jī']],
    q: '^z(?!h)',
  },
  {
    id: 'c', group: 'dental', py: 'c', ipa: 'tsʰ', desc: 'voiceless · aspirated · dental affricate', key: 1,
    frames: affricate({
      closed: 'dentClosed', fric: 'dentFric', vowel: 'dentApprox', at: [114, 148], round: -0.3, asp: true,
      notes: [
        'Same seal as z, against the back of the upper front teeth.',
        'Release: ts, then a strong puff of breath before the voice.',
        'ci: voice buzzes in the s posture.',
      ],
    }),
    how: [
      'Make the z closure.',
      'Release with a strong breath: "ts-h" before the vowel. Something like "it\'s high" said fast.',
    ],
    mistakes: [
      'Reading c as k or s.',
      'Too little aspiration, so it sounds like z.',
    ],
    compare: ['z', 'ch', 'q'],
    words: [['次', 'cì'], ['菜', 'cài'], ['从', 'cóng'], ['草', 'cǎo']],
    contrast: [['次', 'cì'], ['赤', 'chì'], ['气', 'qì']],
    q: '^c(?!h)',
  },
  {
    id: 's', group: 'dental', py: 's', ipa: 's', desc: 'voiceless · dental fricative', key: 1,
    frames: fricative({
      shape: 'dentFric', vowel: 'dentApprox', at: [116, 147], round: -0.4,
      notes: [
        'Blade close to the upper teeth, a narrow groove down the middle. A sharp, high hiss.',
        'si: voice on, same posture, gap a touch wider. Not "see".',
      ],
    }),
    how: [
      'Blade close behind the upper teeth; the tip can rest behind either the upper or the lower front teeth.',
      'A narrow groove, lips neutral or slightly spread: a sharp, high hiss.',
      'In si the vowel continues the s posture with voice.',
    ],
    mistakes: [
      'The consonant is usually fine. The vowel is not: si said as "see" or "suh".',
      'Drifting toward sh or x before i.',
    ],
    compare: ['sh', 'x'],
    words: [['四', 'sì'], ['三', 'sān'], ['所以', 'suǒyǐ'], ['思', 'sī']],
    contrast: [['四', 'sì'], ['是', 'shì'], ['戏', 'xì']],
    q: '^s(?!h)',
  },

  // ---------------- alveolo-palatal ----------------
  {
    id: 'j', group: 'palatal', py: 'j', ipa: 'tɕ', desc: 'voiceless · unaspirated · alveolo-palatal affricate', key: 1,
    frames: affricate({
      closed: 'palClosed', fric: 'palFric', vowel: 'i', at: [160, 126], round: -0.7, vRound: -0.6,
      notes: [
        'Tip down behind the lower teeth. The front of the tongue (not the tip) presses flat on the hard palate.',
        'Release into a soft, bright hiss. No puff. Lips stay spread.',
        'ji: glide straight into ee. The tongue barely moves.',
      ],
    }),
    how: [
      'Anchor the tip behind the lower front teeth.',
      'Press the front of the tongue flat against the hard palate: broad contact, not a point.',
      'Spread the lips as for "ee" and release without a puff. Only ever before i or ü (ju = jü).',
    ],
    mistakes: [
      'English j with the tip up and lips rounded.',
      'ju as "joo". The vowel is ü: rounded lips, front tongue.',
    ],
    compare: ['en-j', 'zh', 'z'],
    words: [['鸡', 'jī'], ['家', 'jiā'], ['今天', 'jīntiān'], ['举', 'jǔ']],
    contrast: [['鸡', 'jī'], ['知', 'zhī'], ['资', 'zī']],
    q: '^j',
  },
  {
    id: 'q', group: 'palatal', py: 'q', ipa: 'tɕʰ', desc: 'voiceless · aspirated · alveolo-palatal affricate', key: 1,
    frames: affricate({
      closed: 'palClosed', fric: 'palFric', vowel: 'i', at: [160, 126], round: -0.7, vRound: -0.6, asp: true,
      notes: [
        'Same seal as j: tip down, tongue front flat on the hard palate.',
        'Release with a bright hiss and a strong puff.',
        'qi: into ee.',
      ],
    }),
    how: [
      'Make the j closure.',
      'Release with a strong puff before the vowel. Never "kw".',
    ],
    mistakes: [
      'English ch (cheese) with the tip up.',
      'Reading q as "kw".',
      'Weak aspiration, so it is heard as j.',
    ],
    compare: ['en-ch', 'ch', 'c'],
    words: [['七', 'qī'], ['去', 'qù'], ['钱', 'qián'], ['请', 'qǐng']],
    contrast: [['七', 'qī'], ['吃', 'chī'], ['次', 'cì']],
    q: '^q',
  },
  {
    id: 'x', group: 'palatal', py: 'x', ipa: 'ɕ', desc: 'voiceless · alveolo-palatal fricative', key: 1,
    frames: fricative({
      shape: 'palFric', vowel: 'i', at: [150, 130], round: -0.8, vRound: -0.6,
      notes: [
        'Tip down behind the lower teeth, tongue front close to the hard palate, lips spread. A bright, soft hiss.',
        'xi: into ee.',
      ],
    }),
    how: [
      'Tip behind the lower teeth, front of the tongue near the hard palate, lips spread.',
      'The hiss is bright and soft, like a whispered "ee" made noisy, somewhere between s and English sh.',
    ],
    mistakes: [
      'English sh: lips forward, tip up.',
      'Reading x as "ks" or "z".',
    ],
    compare: ['en-sh', 'sh', 's'],
    words: [['西', 'xī'], ['下', 'xià'], ['学习', 'xuéxí'], ['谢谢', 'xièxie']],
    contrast: [['戏', 'xì'], ['是', 'shì'], ['四', 'sì']],
    q: '^x',
  },

  // ---------------- aspiration pairs ----------------
  {
    id: 'b', group: 'stops', py: 'b', ipa: 'p', desc: 'voiceless · unaspirated · bilabial stop', key: 1,
    frames: stop({ close: 1, at: [72, 177], notes: ['Lips sealed, pressure behind them.', 'Lips part with only a tiny pop. No breath.', 'Voice starts immediately.'] }),
    how: ['Close the lips.', 'Open them with no puff: the p of "spin", not of "pin".', UNASP],
    mistakes: ['Voicing it like English b: intelligible but foreign.', 'Adding aspiration, so it turns into p.'],
    compare: ['p'],
    words: [['八', 'bā'], ['不', 'bù'], ['北京', 'běijīng']],
    contrast: [['爸', 'bà'], ['怕', 'pà']],
    q: '^b',
  },
  {
    id: 'p', group: 'stops', py: 'p', ipa: 'pʰ', desc: 'voiceless · aspirated · bilabial stop', key: 1,
    frames: stop({ close: 1, at: [72, 177], asp: true, notes: ['Lips sealed, pressure behind them.', 'Lips part with a strong puff. The voice waits.', 'Voice starts late.'] }),
    how: ['Close the lips.', 'Release with a strong breath, more than English p, and delay the voice.', UNASP],
    mistakes: ['English-strength aspiration is often too weak for Mandarin p.'],
    compare: ['b'],
    words: [['怕', 'pà'], ['跑', 'pǎo'], ['朋友', 'péngyou']],
    contrast: [['怕', 'pà'], ['爸', 'bà']],
    q: '^p',
  },
  {
    id: 'd', group: 'stops', py: 'd', ipa: 't', desc: 'voiceless · unaspirated · alveolar stop', key: 1,
    frames: stop({ shape: 'alvClosed', at: [118, 145], notes: ['Tip seals on the gum ridge.', 'Tip drops with no puff.', 'Voice starts immediately.'] }),
    how: ['Tip on the gum ridge.', 'Release without breath: the t of "stop".', UNASP],
    mistakes: ['Voicing it like English d.', 'A flapped d between vowels (American "water").'],
    compare: ['t'],
    words: [['大', 'dà'], ['的', 'de'], ['东', 'dōng']],
    contrast: [['大', 'dà'], ['他', 'tā']],
    q: '^d',
  },
  {
    id: 't', group: 'stops', py: 't', ipa: 'tʰ', desc: 'voiceless · aspirated · alveolar stop', key: 1,
    frames: stop({ shape: 'alvClosed', at: [118, 145], asp: true, notes: ['Tip seals on the gum ridge.', 'Tip drops with a strong puff.', 'Voice starts late.'] }),
    how: ['Tip on the gum ridge.', 'Release with a strong breath before the vowel.', UNASP],
    mistakes: ['Weak aspiration, heard as d.'],
    compare: ['d'],
    words: [['他', 'tā'], ['天', 'tiān'], ['太', 'tài']],
    contrast: [['他', 'tā'], ['大', 'dà']],
    q: '^t',
  },
  {
    id: 'g', group: 'stops', py: 'g', ipa: 'k', desc: 'voiceless · unaspirated · velar stop', key: 1,
    frames: stop({ shape: 'velClosed', at: [236, 124], notes: ['Back of the tongue seals on the soft palate.', 'Release with no puff.', 'Voice starts immediately.'] }),
    how: ['Back of the tongue against the soft palate.', 'Release without breath: the k of "skin".', UNASP],
    mistakes: ['Voicing it like English g.'],
    compare: ['k'],
    words: [['个', 'gè'], ['国', 'guó'], ['高', 'gāo']],
    contrast: [['高', 'gāo'], ['考', 'kǎo']],
    q: '^g',
  },
  {
    id: 'k', group: 'stops', py: 'k', ipa: 'kʰ', desc: 'voiceless · aspirated · velar stop', key: 1,
    frames: stop({ shape: 'velClosed', at: [236, 124], asp: true, notes: ['Back of the tongue seals on the soft palate.', 'Release with a strong puff.', 'Voice starts late.'] }),
    how: ['Back of the tongue against the soft palate.', 'Release with a strong breath before the vowel.', UNASP],
    mistakes: ['Weak aspiration, heard as g.'],
    compare: ['g', 'h'],
    words: [['可', 'kě'], ['开', 'kāi'], ['看', 'kàn']],
    contrast: [['看', 'kàn'], ['干', 'gàn']],
    q: '^k',
  },

  // ---------------- vowels ----------------
  {
    id: 'ü', group: 'vowels', py: 'ü', ipa: 'y', desc: 'close front rounded vowel', key: 2,
    frames: [
      rest(),
      f({ label: 'ee', shape: 'i', round: -0.6, voice: true, air: 'flow', dur: 900, note: 'Start from ee (i): tongue front and high, lips spread.' }),
      f({ label: 'ü', shape: 'i', round: 1, voice: true, air: 'flow', dur: 1400, note: 'Round and push the lips forward. The tongue does not move: that is ü.' }),
    ],
    how: [
      'Say "ee" and freeze the tongue.',
      'Round and protrude the lips as for "oo" without letting the tongue slide back.',
      'Written u after j, q, x, y: 去 qù, 学 xué, 鱼 yú.',
    ],
    mistakes: [
      'Saying "oo": the tongue goes back.',
      'Saying "yoo": a glide from ee to oo instead of one steady vowel.',
    ],
    compare: ['i', 'u'],
    words: [['女', 'nǚ'], ['绿', 'lǜ'], ['鱼', 'yú'], ['去', 'qù']],
    contrast: [['女', 'nǚ'], ['努', 'nǔ'], ['你', 'nǐ']],
    q: 'ü',
  },
  {
    id: 'e', group: 'vowels', py: 'e', ipa: 'ɤ', desc: 'close-mid back unrounded vowel', key: 2,
    frames: [
      rest(),
      f({ label: 'oo', shape: 'u', round: 0.9, voice: true, air: 'flow', dur: 900, note: 'Start from oo (u): tongue back and high, lips rounded.' }),
      f({ label: 'e', shape: 'e', round: -0.3, jaw: 5, voice: true, air: 'flow', dur: 1400, note: 'Unround the lips and drop the jaw a little. The tongue stays back.' }),
    ],
    how: [
      'Start from "oo" with the tongue back.',
      'Unround the lips and lower the jaw slightly. It sounds between "uh" and "oo", with no rounding.',
    ],
    mistakes: [
      'English "uh" (too low and central) or the e of "bed".',
      'In neutral-tone 的 de it does reduce to a schwa, and that is correct.',
    ],
    compare: ['u'],
    words: [['饿', 'è'], ['喝', 'hē'], ['课', 'kè'], ['得', 'dé']],
    contrast: [['饿', 'è'], ['屋', 'wū']],
    q: '^([bpmfdtnlgkhzcsr]|zh|ch|sh)?e$',
  },

  // ---------------- h and nasal finals ----------------
  {
    id: 'h', group: 'other', py: 'h', ipa: 'x', desc: 'voiceless · velar fricative', key: 1,
    frames: [
      rest(),
      f({ label: 'hiss', shape: 'velFric', at: [238, 125], air: 'fric', dur: 1300, note: 'Back of the tongue raised toward the soft palate, as for k, but with a narrow gap. Audible friction.' }),
      f({ label: 'vowel (a)', shape: 'aBack', jaw: 12, voice: true, air: 'flow', dur: 1000, note: 'hā: tongue drops for the vowel.' }),
    ],
    how: [
      'Raise the back of the tongue toward the soft palate, as if for k, and leave a narrow gap.',
      'Blow: you should hear friction at the back of the mouth, a lighter version of the ch in Scottish "loch".',
    ],
    mistakes: [
      'English h is made at the glottis with no tongue constriction. It is understood, but it sounds foreign.',
      'Overdoing it into a harsh, scrapey German "ach".',
    ],
    compare: ['en-h', 'k'],
    words: [['喝', 'hē'], ['好', 'hǎo'], ['黑', 'hēi'], ['会', 'huì']],
    contrast: [['喝', 'hē'], ['科', 'kē']],
    q: '^h',
  },
  {
    id: '-n', group: 'other', py: '-n', ipa: 'n', desc: 'alveolar nasal final', key: 2,
    frames: [
      rest(),
      f({ label: 'a', shape: 'aFront', jaw: 12, voice: true, air: 'flow', dur: 900, note: 'Front a: the vowel before -n is fronted.' }),
      f({ label: '-n', shape: 'alvClosed', velum: 1, at: [118, 145], voice: true, air: 'nasal', dur: 1300, note: 'Tip seals on the gum ridge; the soft palate drops and the sound continues through the nose.' }),
    ],
    how: [
      'Finish the syllable by sealing the tongue tip on the gum ridge.',
      'The soft palate lowers, so the voice continues through the nose.',
      'The vowel before -n is front: an = [an], en = [ən], in = [in].',
    ],
    mistakes: [
      'Letting -n and -ng merge (many southern speakers do).',
      'Dropping the -n into a nasalised vowel.',
    ],
    compare: ['-ng'],
    words: [['安', 'ān'], ['山', 'shān'], ['人', 'rén'], ['心', 'xīn']],
    contrast: [['山', 'shān'], ['伤', 'shāng'], ['人', 'rén'], ['扔', 'rēng'], ['心', 'xīn'], ['星', 'xīng']],
    q: '^([bpmfdtnlgkhzcsr]|zh|ch|sh)?an$',
  },
  {
    id: '-ng', group: 'other', py: '-ng', ipa: 'ŋ', desc: 'velar nasal final', key: 2,
    frames: [
      rest(),
      f({ label: 'a', shape: 'aBack', jaw: 12, voice: true, air: 'flow', dur: 900, note: 'Back a: the vowel before -ng is backed.' }),
      f({ label: '-ng', shape: 'ngClosed', velum: 1, at: [246, 130], voice: true, air: 'nasal', dur: 1300, note: 'Back of the tongue seals on the lowered soft palate; tip stays down; sound through the nose.' }),
    ],
    how: [
      'Seal the back of the tongue against the soft palate; keep the tip down.',
      'The vowel before -ng is back: ang = [ɑŋ], eng = [ɤŋ].',
      'No g release at the end.',
    ],
    mistakes: [
      'Adding a g ("sing-g").',
      'Keeping the vowel front, so 上 shàng drifts toward 善 shàn.',
    ],
    compare: ['-n'],
    words: [['昂', 'áng'], ['上', 'shàng'], ['冷', 'lěng'], ['星', 'xīng']],
    contrast: [['伤', 'shāng'], ['山', 'shān'], ['扔', 'rēng'], ['人', 'rén']],
    q: '^([bpmfdtnlgkhzcsr]|zh|ch|sh)?ang$',
  },
];
