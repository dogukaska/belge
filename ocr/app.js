import { bitmapOf } from "../lib/photo.js?v=1";
import { recognize, toText, closeWorker } from "../lib/ocr-engine.js?v=2";

const $ = (id) => document.getElementById(id);
let running = false;
let files = [];      // seçilen ya da yapıştırılan görseller
let results = [];    // her görselin paragrafları

function update() {
  $("run").disabled = running || !files.length;
  $("file").disabled = running;
  $("copy").disabled = $("download").disabled = running || !$("result").value.trim();
}
function setFiles(list) {
  files = [...list].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
  results = [];
  $("result").value = "";
  $("status").textContent = files.length > 1 ? `${files.length} görsel seçildi.` : files.length ? `${files[0].name || "Yapıştırılan görsel"} seçildi.` : "";
  update();
}
function showText() {
  $("result").value = results.map((r) => toText(r, $("join").checked)).filter(Boolean).join("\n\n");
  update();
}

$("file").addEventListener("change", () => setFiles($("file").files));
$("result").addEventListener("input", update);
$("join").addEventListener("change", () => { if (results.length) showText(); });

// yapıştırma ve sürükleyip bırakma
addEventListener("paste", (e) => {
  if (running || e.target === $("result")) return;
  const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
  if (imgs.length) { e.preventDefault(); setFiles(imgs); $("run").click(); }
});
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  if (!running && e.dataTransfer?.files.length) setFiles(e.dataTransfer.files);
});

$("run").addEventListener("click", async () => {
  if (running || !files.length) return;
  running = true; results = []; update(); $("result").value = "";
  $("status").textContent = "Türkçe okuma motoru hazırlanıyor…";
  try {
    for (const [i, file] of files.entries()) {
      if (!file.size || file.size > 30 * 1024 * 1024) throw Error("30 MB’tan küçük bir görsel seç.");
      const pre = files.length > 1 ? `${i + 1}/${files.length} · ` : "";
      const bitmap = await bitmapOf(file);
      try {
        const w = bitmap.width || bitmap.naturalWidth, h = bitmap.height || bitmap.naturalHeight;
        const r = await recognize(bitmap, w, h, (p) => { $("status").textContent = `${pre}Metin okunuyor… %${Math.round(p * 100)}`; });
        results.push(r.paragraphs);
      } finally { bitmap.close?.(); }
      showText();
    }
    $("status").textContent = $("result").value ? "Metin hazır. Düzeltip kopyalayabilirsin." : "Okunabilir metin bulunamadı.";
  } catch (e) {
    $("status").textContent = typeof e === "string" ? e : e.message || "Metin okunamadı.";
  } finally {
    await closeWorker();
    running = false; update();
  }
});
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("result").value); $("status").textContent = "Kopyalandı."; }
  catch { $("result").select(); $("status").textContent = "Metin seçildi. Kopyalama komutunu kullan."; }
});
$("download").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([$("result").value], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "belge-metni.txt"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
});
