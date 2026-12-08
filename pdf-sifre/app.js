// qpdf (WebAssembly) ile PDF şifreleme ve şifre kaldırma
const $ = (id) => document.getElementById(id);
const BASE = new URL("../vendor/qpdf/", import.meta.url).href;
let file = null, bytes = null, busy = false, scriptReady = null;

function loadScript() {
  scriptReady ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = BASE + "qpdf.js";
    s.onload = () => (typeof window.Module === "function" ? resolve(window.Module) : reject(new Error("PDF aracı açılamadı.")));
    s.onerror = () => { scriptReady = null; reject(new Error("PDF aracı yüklenemedi. Bağlantını kontrol et.")); };
    document.head.append(s);
  });
  return scriptReady;
}

/** qpdf'i yeni bir örnekte çalıştırır. Dönen: { code, out (Uint8Array|null), log } */
async function qpdf(args, input, wantOutput) {
  const factory = await loadScript();
  const log = [];
  const m = await factory({ locateFile: (f) => BASE + f, noInitialRun: true, print: (t) => log.push(t), printErr: (t) => log.push(t) });
  m.FS.writeFile("/in.pdf", input);
  let code;
  try { code = m.callMain(args); } catch (e) { code = typeof e?.status === "number" ? e.status : 2; }
  let out = null;
  if (wantOutput) try { out = m.FS.readFile("/out.pdf"); } catch {}
  return { code, out, log: log.join("\n") };
}

const status = (t) => { $("status").textContent = t; };
function save(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
const base = () => (file?.name || "belge").replace(/\.pdf$/i, "");
function setBusy(on) {
  busy = on;
  document.querySelectorAll("form button, #file").forEach((el) => { el.disabled = on; });
}

for (const [box, ids] of [["show1", ["pw1", "pw2"]], ["show3", ["pw3"]]]) {
  $(box).addEventListener("change", () => ids.forEach((id) => { $(id).type = $(box).checked ? "text" : "password"; }));
}

$("file").addEventListener("change", async () => {
  file = $("file").files[0] || null;
  bytes = null;
  $("lock").hidden = $("unlock").hidden = true;
  status(""); $("info").textContent = "";
  if (!file) return;
  if (!file.size || file.size > 200 * 1024 * 1024) { $("info").textContent = "200 MB’tan küçük bir PDF seç."; return; }
  setBusy(true);
  $("info").textContent = "PDF inceleniyor…";
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(0, 1024)).indexOf("%PDF") < 0) throw new Error("Bu dosya PDF değil. Geçerli bir PDF seç.");
    // --show-encryption: parola gerekmiyorsa 0, açılış parolası varsa 2 döner
    const { code } = await qpdf(["--show-encryption", "/in.pdf"], bytes, false);
    if (code === 0) {
      $("info").textContent = "Bu PDF şifresiz. Parola koyabilirsin.";
      $("lock").hidden = false;
    } else {
      $("info").textContent = "Bu PDF parolalı. Parolasını yazıp şifresini kaldırabilirsin.";
      $("unlock").hidden = false;
      $("pw3").focus();
    }
  } catch (e) {
    $("info").textContent = e.message || "PDF incelenemedi.";
  } finally { setBusy(false); }
});

$("lock").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || !bytes) return;
  const pw = $("pw1").value;
  if (pw.length < 4) return status("Parola en az 4 karakter olmalı.");
  if (pw !== $("pw2").value) return status("İki parola aynı değil.");
  setBusy(true); status("Şifreleniyor…");
  try {
    const { code, out } = await qpdf(["--encrypt", pw, pw, "256", "--", "/in.pdf", "/out.pdf"], bytes, true);
    if ((code !== 0 && code !== 3) || !out) throw new Error("PDF şifrelenemedi.");
    save(out, base() + "-sifreli.pdf");
    status("Şifre kondu. PDF açılırken bu parolayı soracak.");
  } catch (err) { status(err.message); } finally { setBusy(false); }
});

$("unlock").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || !bytes) return;
  setBusy(true); status("Şifre kaldırılıyor…");
  try {
    const { code, out, log } = await qpdf(["--password=" + $("pw3").value, "--decrypt", "/in.pdf", "/out.pdf"], bytes, true);
    if ((code !== 0 && code !== 3) || !out) throw new Error(/invalid password/i.test(log) || !log ? "Parola yanlış." : "Şifre kaldırılamadı.");
    save(out, base() + "-sifresiz.pdf");
    status("Şifre kaldırıldı. Yeni PDF parola sormadan açılır.");
  } catch (err) { status(err.message); } finally { setBusy(false); }
});
