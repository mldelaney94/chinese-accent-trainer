# chinese-accent-trainer

Shadowing trainer on CCTV 新闻联播. No ASR anywhere: the 文稿 supplies the text, forced
alignment supplies the timing, your ears supply the comparison. Everything local, MLX.

```sh
uv run trainer ingest 2026-10-31      # or a single VIDE… URL; --no-translate to skip the LLM
uv run trainer translate              # fill in English later
uv run trainer list                   # status + QC flags per segment
uv run trainer serve                  # http://127.0.0.1:8765
```

Data under `data/` (`TRAINER_DATA` relocates it): `trainer.sqlite`, `audio/{guid}.wav`,
`segments/{guid}.json`. Key everywhere is CCTV's 32-hex content GUID. Your recordings stay in
the browser (blob URLs) and are gone on reload — by design, a take is for immediate listening.

## 1. Forced alignment — `src/trainer/align.py`

**Model:** `mlx-community/Qwen3-ForcedAligner-0.6B-8bit`, loaded through `mlx_audio.stt.utils.load_model`,
called as `model.generate(audio=<16 kHz float32>, text=<joined 文稿>, language="Chinese")`.

- **Tokenisation.** The aligner tokenises Chinese itself: each CJK character = one token,
  runs of Latin/digits = one token, punctuation/whitespace dropped. `tokenize()` mirrors
  that (`tokenize_chinese_mixed` in mlx_audio) so each returned timestamp maps back to
  character indices in the original transcript; `_check_tokens` asserts the two streams match
  exactly and raises otherwise.
- **Resolution** is 80 ms frames. Broadcast syllables measured at median 160 ms, p95 320 ms —
  boundaries are good to a few tens of ms, not better.
- **Long audio.** Reliable to ~270 s. Over `ALIGN_WINDOW_S` (240 s) it runs iteratively:
  feed a 240 s audio window plus `win_s × chars_per_s × 1.2` tokens of text, trust only items
  ending before `ALIGN_TRUST_S` (200 s) and monotonic, re-estimate `chars_per_s` from what
  was trusted, advance the offset. Validated on a doubled 285 s input: ≤1 frame off the
  single-pass result, monotonic across the seam.
- **Pinyin is not aligned.** One character = one syllable, so `enrich.py` gives each
  character a pinyin (pypinyin `Style.TONE`, phrase context from rjieba words) and the pinyin
  inherits the character's `start/end`. Tones shown are underlying; pypinyin's phrase dict
  stores sandhi'd 一/不 (yí gè, bú shì) as data, not via a flag, so those two are reverted
  in `pinyin_for`. rjieba word spans are display grouping only; publisher `tag` terms and
  the headline are added to its dictionary first (`算力网` otherwise splits as 算力/网是).
- **QC** (`qc()`), written to `qc_flags`: syllables <40 ms (text with no audio), >1 s with
  the worst example (audio with no text), non-monotonic starts (collapse), >3 s head or
  >5 s tail uncovered, unaligned tokens. Before aligning, `transcript_coverage` =
  Han chars ÷ (audio_s × 4.2); <0.5 raises `TranscriptCoverageError` → segment `unusable`
  (the 文稿 summarises interview soundbites rather than transcribing them); <0.8 is flagged.

## 2. CCTV ingestion — `src/trainer/cctv.py`, `pipeline.py`

All verified against the live site, Nov 2026.

| step | source | how |
|---|---|---|
| daily listing | `https://tv.cctv.com/lm/xwlb/day/YYYYMMDD.shtml` | static HTML; `li > a[href*='VIDE']`, `title` attr, `span` duration. 完整版 detected by `^《新闻联播》\d{8}` and skipped unless `--include-full` |
| content key | segment page source | `var guid = "<32 hex>"` — the `VIDE…` slug in the URL is a page label, not the content id |
| transcript | `<div id="content_area"> p` | lexbor parse (`selectolax.lexbor`); whitespace collapsed; first paragraph's editorial byline `央视网消息（新闻联播）：` stripped (not spoken) |
| headline | `<title>` minus `[视频]` prefix | |
| stream info | `https://vdn.apps.cntv.cn/api/getHttpVideoInfo.do?pid=GUID&idl=32&idlr=32&modifyed=false&url=…` | JSON; takes every `url` in `video.chapters4` (128 kbps AAC), falling back chapters3→2→chapters (32 kbps). **Long videos are split into ~240 s chapter files** — all are downloaded and concatenated, otherwise you align half the audio. Also returns `totalLength`, `f_pgmtime`, `tag` (used as segmenter hints) |
| download | CDN | `_download_file`: resumable `Range: bytes=N-`, handles 206/416, 8 attempts, `.part` kept on failure. The CDN closes connections mid-body routinely |
| transcode | ffmpeg | concat demuxer if >1 chapter → `-vn -ac 1 -ar 16000 -c:a pcm_s16le` |

`pipeline.process_url`: page → `upsert_segment` → `resolve_media` → download (only if the WAV
is missing; `--force` re-aligns, never re-downloads) → `build_chars` → `enrich` → optional
translate → `data/segments/{guid}.json` with `paragraphs, english, chars[{i,p,ch,start,end,py}],
words[{p,s,e,w}], qc_flags`. Status column: `new→audio→aligned→enriched→translated→ready`,
or `unusable` / `failed` with `error`.

Translation (`translate.py`) is the only LLM: `mlx-community/Qwen3-8B-4bit` via mlx-lm,
`enable_thinking=False`, temp 0, one paragraph per call, glossary pinned in the system
prompt (十五五 was hallucinated as "14th Five-Year Plan" without it). Extend the glossary
as you read.

## 3. Comparing my speech to the anchor's — `app/app.js`

No library, no model, no metric: you listen. The earlier Praat-F0 + DTW overlay was removed —
a time-warped contour told me less than hearing the two voices together.

- **Select a paragraph** (click any character). The practice panel is a floating, draggable
  box (`⠿` to drag, `▾` to collapse to buttons).
- **record** → `MediaRecorder` on the raw mic (`echoCancellation/noiseSuppression/autoGainControl`
  all off), webm/opus or mp4, kept as a blob URL in the page. Nothing is uploaded.
- **along** (checkbox) → record starts the reference from the highlighted character (or the
  paragraph start if the playhead is outside it) so you speak with her. Loop is suppressed
  while recording. Wear headphones or the mic records her too.
- **▶ reference / ▶ mine** → each alone. **▶ both** → together. For an along-take they start
  in sync from where you began. For a solo take, the leading silence before your first
  syllable (first 10 ms frame above −35 dBFS, via `decodeAudioData`) delays the reference so
  the two onsets coincide. Your take sets the duration: when it ends, everything stops.
- **■ stop** / `Esc` → silence the main `<audio>`, any playing take, and any pending start timer.

Keys: `space` play/pause · `←`/`→` ±3 s · `r` record · `p` hide pinyin · `Esc` stop all.

The record/onset/stop-all plumbing and the floating panel live in `app/practice.js`, shared
with the phoneme page.

## 4. Articulation page — `app/phonemes.html`

`/phonemes.html` (发音 tab). One entry per trouble spot for English speakers: retroflex
zh ch sh r, dental z c s, alveolo-palatal j q x, the aspiration pairs b/p d/t g/k, ü, e [ɤ],
h [x], and -n / -ng.

- **Diagram** (`vocal-tract.js`): midsagittal SVG, face left. A pose is 9 tongue-surface
  points + lip rounding/closure + jaw + velum; frames interpolate pointwise (smoothstep), so
  every entry in `SHAPES` must keep the same point count. Air particles run along a centreline
  hugging the palate (the tongue is drawn over them, so contact hides them); `hold` queues them
  behind the seal, `fric` adds turbulence and hiss marks, `asp` a puff at the lips, `nasal`
  reroutes through the nose. Vibrating folds + "∿ voice" when voiced.
- **Steps** (`phoneme-data.js`): rest → closure → release → vowel for affricates and stops,
  rest → hiss → vowel for fricatives. Step with `←`/`→` or click a step; `space` pauses.
- **Compare**: dashed overlay of another phoneme's key pose or an English approximation
  (sh, ch/j, r, h) — these English shapes are illustrative, not measured.
- **Hear it**: example words from `GET /api/tts?text=` (`tts.py`): macOS `say -v Tingting`
  (`TRAINER_TTS_VOICE`) → ffmpeg → `data/tts/{sha1}.wav`, cached. Not the browser's
  `speechSynthesis`, which in Chromium on macOS truncates zh-CN voices to a ~150 ms pop. Plus
  anchor clips from the corpus: `GET /api/examples?q=<regex>` (`examples.py`) matches the
  regex against toneless pinyin (ü spelled out, also in ju/qu/xu/yu) and returns distinct
  words, most frequent first, with the word's span in the segment WAV. Words with any syllable
  outside the `SYLLABLE_MIN_S…MAX_S` band are skipped as badly aligned.
- **Practice**: same record / ▶ reference / ▶ mine / ▶ both (onset-aligned) as the broadcast
  page; the reference is whichever example chip is selected. `slow` slows the reference.

## 5. Drills — `app/drill.html`

`/drill.html` (操练 tab), items in `drill-data.js`, 20 per session, drawn from one pack.

- **Packs** (`PACKS`) cover the inventory rather than only the initials: tones, tone pairs,
  -n/-ng, flat↔retroflex, aspiration, palatals, neutral tone, e/uo/ou, sandhi (3+3, 一, 不),
  ü, r/l, 儿化. A pack groups *confusable* sounds — same manner, different place, or one tone
  against another — since a category boundary is only learned from both sides of it.
- **Order**: dependency first (`needs`: no tone pairs before tones, no ü before j q x), then
  among ready packs the highest `freq` × miss rate, where `freq` is a hand estimate of how much
  speech the pack touches and miss rate is `(miss+1)/(n+2)` over the pack's items. Passed packs
  float to the top; the first ready, unpassed one is "next up". Packs whose prerequisites aren't
  passed can still be drilled, with a warning.
- **Passing**: 18 right of the pack's last 20 听辨 answers (`drillLog` in `localStorage`).
  Self-graded 跟读 doesn't count while the ear is still being trained, except in packs with no
  listening items (sandhi, neutral tone, 儿化). Pinyin shows written tones throughout, so those
  packs test applying the rules.
- **听辨 (listen)**: one word of a minimal set plays (商业/桑叶, 开饭/开放, 汤/糖/躺/烫 …); pick
  which. Options differ in one feature: initial, final or tone. After answering, each option
  replays on click. Keys `1`–`4`, `space` replay, `enter` next.
- **跟读 (say)**: a word from the pack — a retroflex run (长城), a flat↔retroflex trap (组织), a
  tone combination (苹果), a sandhi case (你好), an -n/-ng word (进行) … Record (`r`); on stop it plays ▶ both, with the delay
  set by the difference between your leading silence and the reference's. Grade yourself
  `1` clean / `2` slipped — no automatic scoring, same as the broadcast page. `p` blurs pinyin.
- Initials are coloured by series (retroflex / dental / palatal / l). Per-item history is in
  `localStorage` (`drillStats`); selection weights unseen items 1.5 and seen ones
  (misses+1)/(attempts+1), never repeating the last five. The sidebar lists packs in order with
  each one's score over its last 20.
- Audio is `/api/tts` fetched once per word as a blob (so its onset can be measured). Single
  characters with more than one reading (多音字) are kept out of the sets because `say` reads them in isolation.

## Things that will bite

- A segment's 文稿 can be a summary (interview pieces) — check `qc_flags` and `status` before
  trusting the highlighting.
- 多音字 are resolved by phrase context, not always correctly (各展所长 came out *suǒ zhǎng*).
  Double-click a syllable to correct it: marks or tone numbers (`chang2`), Enter saves, empty
  reverts. Edits go straight into `segments/{guid}.json` (pypinyin's reading kept as `py_auto`)
  and are lost if you re-run `ingest --force` on that segment.
- Highlighting polls `audio.currentTime` via rAF with binary search over `chars`, not
  `timeupdate` (which fires ~4 Hz).
- Models (~1.4 GB aligner, ~4.6 GB translator) download from Hugging Face on first use.
  Needs `brew install uv ffmpeg`, `uv sync`.
