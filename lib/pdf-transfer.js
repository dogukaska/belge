const destination = "/belge/pdf-araclari/?arac=kucult";
const origin = location.origin;
const ready = "dijital-caki:tarayici-pdf-hazir";
const receive = "dijital-caki:tarayici-pdf";
const received = "dijital-caki:tarayici-pdf-alindi";
const wait = 8000;

export function scanPdfExport(button, fallback) {
  let pdf;
  let cancel = () => {};

  function unavailable() {
    fallback.classList.remove("hidden");
  }

  button.addEventListener("click", () => {
    if (!pdf) return;
    fallback.classList.add("hidden");
    let target;
    try {
      target = window.open(destination + "&aktarim=tarayici", "_blank");
    } catch {}
    if (!target || target.closed) {
      unavailable();
      return;
    }

    button.disabled = true;
    let sent = false;
    function finish() {
      window.removeEventListener("message", message);
      clearTimeout(timer);
      button.disabled = false;
      cancel = () => {};
    }
    function fail() {
      finish();
      unavailable();
    }
    function message(event) {
      if (event.origin !== origin || event.source !== target) return;
      if (event.data === ready && !sent) {
        sent = true;
        try {
          target.postMessage({ type: receive, ...pdf }, origin);
        } catch {
          fail();
        }
      } else if (event.data === received && sent) {
        finish();
      }
    }
    const timer = setTimeout(fail, wait);
    cancel = finish;
    window.addEventListener("message", message);
  });

  function clear() {
    cancel();
    pdf = undefined;
    button.classList.add("hidden");
    fallback.classList.add("hidden");
  }

  window.addEventListener("pagehide", clear);
  return {
    clear,
    show(blob, name) {
      clear();
      pdf = { blob, name };
      button.classList.remove("hidden");
    },
  };
}

export function receiveScannedPdf(open, unavailable) {
  const source = window.opener;
  if (!source) {
    unavailable();
    return () => {};
  }

  function stop() {
    clearTimeout(timer);
    window.removeEventListener("message", message);
  }
  function message(event) {
    if (event.origin !== origin || event.source !== source || event.data?.type !== receive) return;
    const { blob, name } = event.data;
    if (!(blob instanceof Blob) || blob.type !== "application/pdf" || typeof name !== "string") return;
    stop();
    source.postMessage(received, origin);
    open(new File([blob], name, { type: blob.type }));
  }
  const timer = setTimeout(() => {
    stop();
    unavailable();
  }, wait);
  window.addEventListener("message", message);
  source.postMessage(ready, origin);
  window.addEventListener("pagehide", stop, { once: true });
  return stop;
}
