// Türkçe yazı tanıma (tesseract.js, tamamen tarayıcıda). Metni Kopyala ve Görsel Gizle kullanır.
// Not: Tesseract'ın sayfa düzeni okuması (PSM 3) bazı satırları atlayabiliyor. Bu yüzden görsel
// ikinci kez "dağınık yazı" kipinde (PSM 11) okunur ve atlanan satırlar sonuca eklenir.

const TESS = "/pdf-epub/vendor/tesseract/";
const DICT = "/pdf-epub/lib/dict.js?v=20261126e";
const DICT_DATA = "/pdf-epub/lang/tr-words.txt.gz";
let workerPromise = null;

function loadScript() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = TESS + "tesseract.min.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Yazı tanıma motoru yüklenemedi."));
    document.head.append(s);
  });
}

let progressHandler = null;
export function getWorker() {
  workerPromise ??= (async () => {
    await loadScript();
    return window.Tesseract.createWorker("tur", 1, {
      workerPath: TESS + "worker.min.js", corePath: TESS + "core/", langPath: "/pdf-epub/lang",
      logger: (e) => { if (e.status === "recognizing text") progressHandler?.(e.progress); },
    });
  })().catch((e) => { workerPromise = null; throw e; });
  return workerPromise;
}

export async function closeWorker() {
  const p = workerPromise;
  workerPromise = null;
  if (p) await (await p.catch(() => null))?.terminate().catch(() => {});
}

/**
 * Görseli okumaya hazırlar: gri ton, koyu zeminli ekran görüntüleri ters çevrilir,
 * küçük görseller büyütülür, çok büyükler küçültülür.
 */
export function prepare(src, w, h) {
  const big = Math.max(w, h);
  const scale = big < 1000 ? Math.min(3, 2000 / big) : big > 4000 ? 4000 / big : 1;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const cx = c.getContext("2d", { willReadFrequently: true });
  cx.fillStyle = "#fff";
  cx.fillRect(0, 0, c.width, c.height);
  cx.imageSmoothingQuality = "high";
  cx.drawImage(src, 0, 0, c.width, c.height);
  const d = cx.getImageData(0, 0, c.width, c.height), p = d.data;
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) {
    const y = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
    p[i] = p[i + 1] = p[i + 2] = y;
    sum += y;
  }
  if (sum / (p.length / 4) < 110) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
  cx.putImageData(d, 0, 0);
  return { canvas: c, scale: c.width / w };
}

/**
 * Dönen: { paragraphs: [[{text,x0,x1}]], lines: [[{t,c,box}]], words }
 * Kutular asıl görselin piksel ölçeğindedir.
 */
export async function recognize(src, w, h, onProgress) {
  const worker = await getWorker();
  const { canvas, scale } = prepare(src, w, h);
  try {
    progressHandler = (p) => onProgress?.(p * 0.7);
    await worker.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" });
    const main = (await worker.recognize(canvas, {}, { blocks: true, text: false })).data;
    progressHandler = (p) => onProgress?.(0.7 + p * 0.3);
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    const sparse = (await worker.recognize(canvas, {}, { blocks: true, text: false })).data;
    const out = merge(main, sparse, scale);
    await fixLetters(out);
    return out;
  } finally {
    progressHandler = null;
    canvas.width = canvas.height = 0;
  }
}

function merge(main, sparse, scale) {
  const conv = (x) => ({ t: x.text.trim(), c: x.confidence, box: [x.bbox.x0 / scale, x.bbox.y0 / scale, x.bbox.x1 / scale, x.bbox.y1 / scale] });
  const good = (x) => x.text && x.text.trim() && !(x.confidence < 35 && /^[^\p{L}\p{N}]+$/u.test(x.text.trim()));
  const paras = [];
  for (const b of main.blocks || []) for (const p of b.paragraphs || []) {
    const lines = [];
    for (const l of p.lines || []) {
      const lw = (l.words || []).filter(good).map(conv);
      if (lw.length) lines.push({ text: lw.map((x) => x.t).join(" "), x0: l.bbox.x0, x1: l.bbox.x1, words: lw });
    }
    if (lines.length) paras.push({ y: lines[0].words[0].box[1], lines });
  }
  const found = paras.flatMap((p) => p.lines.flatMap((l) => l.words));
  const covered = (wd) => {
    const cx = (wd.box[0] + wd.box[2]) / 2, cy = (wd.box[1] + wd.box[3]) / 2;
    return found.some((m) => cx >= m.box[0] - 2 && cx <= m.box[2] + 2 && cy >= m.box[1] - 2 && cy <= m.box[3] + 2);
  };
  for (const b of sparse.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    const lw = (l.words || []).filter(good).map(conv);
    const miss = lw.filter((wd) => !covered(wd));
    if (!miss.length || miss.length < lw.length * 0.6) continue;
    if (!miss.some((wd) => wd.c >= 55 && /[\p{L}\p{N}]{2,}/u.test(wd.t))) continue;
    const line = { text: miss.map((x) => x.t).join(" "), x0: l.bbox.x0, x1: l.bbox.x1, words: miss };
    const top = Math.min(...miss.map((x) => x.box[1])), bot = Math.max(...miss.map((x) => x.box[3])), lh = bot - top;
    const edge = (ws, k) => (k === "top" ? Math.min(...ws.map((x) => x.box[1])) : Math.max(...ws.map((x) => x.box[3])));
    const sameCol = (p) => Math.abs(p.lines[0].words[0].box[0] - miss[0].box[0]) < lh * 1.5;
    // atlanan satır bir paragrafın hemen üstünde ya da altındaysa o paragrafa katılır
    const below = paras.find((p) => sameCol(p) && edge(p.lines[0].words, "top") - bot >= -lh * 0.3 && edge(p.lines[0].words, "top") - bot < lh * 0.9);
    const above = paras.find((p) => sameCol(p) && top - edge(p.lines.at(-1).words, "bot") >= -lh * 0.3 && top - edge(p.lines.at(-1).words, "bot") < lh * 0.9);
    if (below) { below.lines.unshift(line); below.y = top; }
    else if (above) above.lines.push(line);
    else paras.push({ y: top, lines: [line] });
  }
  paras.sort((a, b) => a.y - b.y);
  const lines = paras.flatMap((p) => p.lines.map((l) => l.words));
  return {
    paragraphs: paras.map((p) => p.lines.map(({ text, x0, x1 }) => ({ text, x0, x1 }))),
    lines,
    words: lines.flat(),
  };
}

/**
 * Paragrafları metne çevirir. join açıksa sağ kenara kadar dolu satırlar birleştirilir,
 * satır sonunda tireyle bölünen sözcükler tek sözcük yapılır. Kısa satırlar ve listeler ayrı kalır.
 */
export function toText(paragraphs, join) {
  return paragraphs.map((lines) => {
    if (!join || lines.length < 2) return lines.map((l) => l.text).join("\n");
    const left = Math.min(...lines.map((l) => l.x0)), right = Math.max(...lines.map((l) => l.x1));
    const full = (l) => l.x1 - left >= (right - left) * 0.8;
    let out = lines[0].text;
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1], cur = lines[i].text;
      if (full(prev) && /\p{Ll}-$/u.test(out) && /^\p{Ll}/u.test(cur)) out = out.slice(0, -1) + cur;
      else if (full(prev) && !/[:;]$/.test(prev.text) && (/^[\p{Ll}\d(“"']/u.test(cur) || prev.text.length >= 40)) out += " " + cur;
      else out += "\n" + cur;
    }
    return out;
  }).join("\n\n");
}

// ---------- Türkçe harf düzeltme
// Okuma modeli özellikle BÜYÜK HARFLİ yazıda Ö, Ü, Ş, Ç, Ğ, İ işaretlerini kaçırabiliyor (ÖDEME → ODEME).
// Türkçe sözlükte (≈630 bin kelime) bulunmayan ya da çok nadir olan kelimelerin harf işaretli
// biçimleri denenir; sözlükte belirgin biçimde daha yaygın olan seçilir.
// Yalnızca işaret EKLENİR (O→Ö, I→İ …), hiçbir zaman silinmez: sözlükte "onunden" gibi işaretsiz
// yazımlar da bulunduğu için ters yön doğru kelimeleri bozar.
const SWAP = { ı: "i", o: "ö", u: "ü", s: "ş", c: "ç", g: "ğ" };
let dict = null;

async function loadDictionary() {
  if (dict === false) return null;
  try {
    const m = await import(DICT);
    await m.loadDict(DICT_DATA);
    dict = m;
  } catch { dict = false; }
  return dict || null;
}

function caseOf(w) {
  if (w === w.toLocaleUpperCase("tr") && w !== w.toLocaleLowerCase("tr")) return "upper";
  if (w[0] === w[0].toLocaleUpperCase("tr") && w.slice(1) === w.slice(1).toLocaleLowerCase("tr")) return "title";
  return "lower";
}
function applyCase(w, c) {
  if (c === "upper") return w.toLocaleUpperCase("tr");
  if (c === "title") return w[0].toLocaleUpperCase("tr") + w.slice(1);
  return w;
}

/** Bir kelimenin en olası Türkçe yazımı (değişiklik yoksa null) */
export function betterSpelling(core, freq) {
  if (core.length < 2 || core.length > 24 || !/^[\p{L}]+$/u.test(core)) return null;
  const c = caseOf(core);
  // küçük harfli yazıyı model zaten iyi okuyor; yalnızca BÜYÜK HARFLİ ve Baş Harfi Büyük kelimeler.
  // 4 harfe kadar büyük harfli kelimeler kısaltma olabilir (IBAN, KDV, SGK)
  if (c === "lower" || (c === "upper" && core.length <= 4)) return null;
  // büyük harfli kelimede "I" çoğu zaman aslında "İ"dir; küçültürken ikisini de dene
  const low = core.toLocaleLowerCase("tr");
  const pos = [...low].map((ch, i) => (SWAP[ch] ? i : -1)).filter((i) => i >= 0);
  if (!pos.length || pos.length > 10) return null;
  const cur = freq(low);
  if (c === "title" && cur >= 500) return null;
  let best = null, bestF = 0;
  const chars = [...low];
  for (let mask = 1; mask < 1 << pos.length; mask++) {
    const v = chars.slice();
    for (let b = 0; b < pos.length; b++) if (mask & (1 << b)) v[pos[b]] = SWAP[v[pos[b]]];
    const f = freq(v.join(""));
    if (f > bestF) { bestF = f; best = v.join(""); }
  }
  if (!best) return null;
  // okunan yazım sözlükte hiç yoksa, sözlükte bulunan işaretli biçim büyük olasılıkla doğrudur
  const ok = cur === 0 ? bestF >= 8
    : c === "upper" ? bestF >= 60 && bestF >= cur * 4
    : bestF >= 500 && bestF >= cur * 50;
  return ok ? applyCase(best, c) : null;
}

async function fixLetters(out) {
  const words = out.lines.flat();
  // yalnızca düzeltilecek aday varsa sözlük indirilir (2 MB, bir kere)
  // yalnızca şüpheli kelime varsa sözlük indirilir (2 MB, bir kere): büyük harfli ya da "I" ile
  // başlayan kelime veya okuma güveni düşük kelime
  const need = words.some((w) => /\p{L}{2,}/u.test(w.t) && (w.c < 75 || /I/.test(w.t)
    || (w.t === w.t.toLocaleUpperCase("tr") && /[IOUSCG]/.test(w.t))));
  if (!need) return;
  const d = await loadDictionary();
  if (!d) return;
  const changed = new Map();
  for (const w of words) {
    if (/[@\d]|:\/\/|www\./i.test(w.t)) continue;   // e-posta, bağlantı, kod: dokunma
    // "Sultangazi/Istanbul" gibi birleşik yazılarda her harf dizisi ayrı denenir
    const fixed = w.t.replace(/\p{L}+/gu, (run) => betterSpelling(run, d.dictFreq) ?? run);
    if (fixed !== w.t) { changed.set(w.t, fixed); w.t = fixed; }
  }
  if (!changed.size) return;
  // paragraf metinlerini düzeltilmiş kelimelerle yeniden kur
  out.paragraphs = out.paragraphs.map((lines) => lines.map((l) => ({
    ...l, text: l.text.split(" ").map((t) => changed.get(t) ?? t).join(" "),
  })));
}
