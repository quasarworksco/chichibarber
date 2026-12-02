/* =========================================================
   CHICHI BARBER — interacciones ligeras + reservas en tiempo real (Firestore)
   Sin librerías externas: el contenido es visible desde el primer render.
   ========================================================= */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const id = (x) => document.getElementById(x);

  const yearEl = id("year"); if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Nav sólido + barra móvil ---------- */
  const nav = id("nav");
  const mbar = id("mbar");
  const card = id("bookingCard");
  let cardVisible = false;
  const onScroll = () => {
    const y = scrollY;
    nav?.classList.toggle("is-solid", y > 40);
    mbar?.classList.toggle("is-visible", y > innerHeight * 0.6 && !cardVisible);
  };
  addEventListener("scroll", onScroll, { passive: true });
  if (card && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { cardVisible = e.isIntersecting; onScroll(); }, { threshold: 0.15 }).observe(card);
  }
  onScroll();

  /* ---------- Copiar datos de pago ---------- */
  $$(".copy").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.classList.add("done"); showToast("Copiado"); setTimeout(() => b.classList.remove("done"), 1600); }
    catch { showToast("No se pudo copiar", true); }
  }));

  function showToast(msg, err = false) {
    const el = id("toast"); if (!el) return;
    el.textContent = msg; el.className = "toast show" + (err ? " error" : "");
    clearTimeout(showToast._t); showToast._t = setTimeout(() => el.classList.remove("show"), 3200);
  }

  /* ========================================================= Reservas (Firestore) ========================================================= */
  if (!id("reserva")) return;

  const firebaseConfig = {
    apiKey: "AIzaSyBQp5mklZGHAq6ogwk-8ZSlAFhlDT5DpHI",
    authDomain: "chichibarber-29cc7.firebaseapp.com",
    projectId: "chichibarber-29cc7",
    storageBucket: "chichibarber-29cc7.firebasestorage.app",
    messagingSenderId: "26086335383",
    appId: "1:26086335383:web:cdc9588208bc0f6f45dad2"
  };
  const CITAS = "citas";
  const TURNOS = ["11 AM","12 PM","1 PM","2 PM","3 PM","4 PM","5 PM","6 PM","7 PM","8 PM","9 PM","10 PM","11 PM"];
  const SERVICIOS = { corte:{nombre:"Corte de Cabello",precio:7}, barba:{nombre:"Arreglo de Barba",precio:1}, combo:{nombre:"Corte + Barba",precio:8} };
  const DOW = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
  const MESES = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  const WA_NUM = "584246783781";

  const nowVE = () => new Date(Date.now() + new Date().getTimezoneOffset()*60000 - 4*3600000);
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const hora24 = (t) => { const i = TURNOS.indexOf(t); return i < 0 ? -1 : 11 + i; };
  const usd = (n) => '$' + n;

  let fs = null, db = null;
  let citas = [], semana = [], fSel = "", hSel = "", svcSel = "corte", conectado = false, enviando = false;

  function buildSemana() {
    semana = []; const base = nowVE();
    for (let i = 0; semana.length < 6 && i < 8; i++) {
      const d = new Date(base); d.setDate(base.getDate()+i);
      if (d.getDay() === 0) continue;
      semana.push({ fecha: fmt(d), dow: DOW[d.getDay()], num: d.getDate(), mes: MESES[d.getMonth()] });
    }
    fSel = semana[0].fecha;
  }

  async function conectar() {
    try {
      const [appMod, fsMod] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js")
      ]);
      fs = fsMod; db = fs.getFirestore(appMod.initializeApp(firebaseConfig));
      const fechas = semana.map(s => s.fecha);
      const q = fs.query(fs.collection(db, CITAS), fs.where("fecha", "in", fechas));
      fs.onSnapshot(q, (snap) => { citas = snap.docs.map(d => d.data()); conectado = true; renderAll(); }, sinConexion);
    } catch (e) { sinConexion(e); }
  }
  function sinConexion(e) {
    console.error("Firestore:", e); conectado = false;
    const m = id("bkStatusM"), d = id("bkStatusDot");
    if (m) { m.textContent = "Sin conexión · recarga la página"; m.className = "booking__status-m"; }
    if (d) d.className = "status-dot";
    const h = id("heroLiveTxt"); if (h) h.textContent = "Reserva por WhatsApp: +58 424-6783781";
    validar();
  }
  const citasDe = (f) => citas.filter(c => c.fecha === f);
  const ocupado = (f, h) => citasDe(f).some(c => c.hora === h);
  const libresHoy = () => {
    const hoy = fmt(nowVE()), h = nowVE().getHours();
    return TURNOS.filter(t => hora24(t) > h && !ocupado(hoy, t));
  };

  function renderAll() { renderDias(); renderHoras(); renderDispo(); renderStatus(); renderResumen(); renderHero(); }

  function renderHero() {
    const el = id("heroLiveTxt"); if (!el || !conectado) return;
    const d = nowVE();
    const libres = d.getDay() === 0 ? [] : libresHoy();
    if (libres.length) el.textContent = libres.length === 1 ? `Hoy queda 1 turno · ${libres[0]}` : `Hoy quedan ${libres.length} turnos · próximo ${libres[0]}`;
    else {
      const sig = semana.find(s => s.fecha !== fmt(d) && citasDe(s.fecha).length < TURNOS.length);
      el.textContent = sig ? `Hoy ya no hay cupo · aparta para el ${sig.dow} ${sig.num}` : "Escríbenos por WhatsApp para tu cita";
    }
  }

  function renderDias() {
    const g = id("gridDias"); if (!g) return; g.innerHTML = "";
    semana.forEach((s) => {
      const libres = TURNOS.length - citasDe(s.fecha).length;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "dia-cell" + (s.fecha === fSel ? " is-active" : "");
      el.setAttribute("aria-pressed", s.fecha === fSel);
      el.setAttribute("aria-label", `${s.dow} ${s.num} ${s.mes}`);
      el.innerHTML = `<span class="dia-dow">${s.dow}</span><span class="dia-num">${s.num}</span><span class="dia-free${libres<=0?' lleno':''}">${conectado ? (libres<=0?'Lleno':libres+' libres') : '·'}</span>`;
      el.onclick = () => { fSel = s.fecha; hSel = ""; renderAll(); };
      g.appendChild(el);
    });
  }
  function renderHoras() {
    const g = id("gridHoras"); if (!g) return; g.innerHTML = "";
    const hoy = fmt(nowVE()), hAhora = nowVE().getHours();
    let disponibles = 0;
    TURNOS.forEach((t) => {
      const pasado = fSel === hoy && hora24(t) <= hAhora;
      const oc = ocupado(fSel, t);
      const el = document.createElement("button");
      el.type = "button";
      if (oc) { el.className = "hora-cell ocupado"; el.disabled = true; el.innerHTML = `<span class="hora-time">${t}</span><span class="hora-tag rojo">Reservado</span>`; }
      else if (pasado) return; // horas ya pasadas: no se muestran
      else {
        disponibles++;
        el.className = "hora-cell" + (hSel === t ? " is-sel" : "");
        el.setAttribute("aria-pressed", hSel === t);
        el.innerHTML = `<span class="hora-time">${t}</span><span class="hora-tag">Libre</span>`;
        el.onclick = () => { hSel = (hSel === t ? "" : t); renderHoras(); renderResumen(); if (hSel) id("svcSelect")?.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
      }
      g.appendChild(el);
    });
    if (conectado && !disponibles) {
      const p = document.createElement("p"); p.className = "horas-empty";
      p.textContent = "No quedan horarios este día. Elige otro día arriba.";
      g.appendChild(p);
    }
  }
  function renderDispo() {
    const total = TURNOS.length, oc = citasDe(fSel).length, libres = Math.max(0, total - oc);
    const b = id("dispoBadge"); if (b) b.textContent = conectado ? `${libres} de ${total} libres` : "— libres";
  }
  function renderStatus() {
    if (!conectado) return;
    const m = id("bkStatusM"), dt = id("bkStatusDot"); if (!m) return;
    const d = nowVE(), h = d.getHours();
    if (d.getDay() === 0 || h < 11 || h > 23) { m.textContent = "Cerrado ahora · puedes reservar igual"; m.className = "booking__status-m"; dt.className = "status-dot"; return; }
    const slot = TURNOS[Math.min(h - 11, TURNOS.length - 1)];
    if (ocupado(fmt(d), slot)) { m.textContent = "Atendiendo ahora"; m.className = "booking__status-m dorado"; dt.className = "status-dot dorado"; }
    else { m.textContent = "Disponible ahora"; m.className = "booking__status-m verde"; dt.className = "status-dot verde"; }
  }
  function renderResumen() {
    const r = id("resumen"), txt = id("resumenTxt"); if (!r) return;
    const svc = SERVICIOS[svcSel];
    id("resumenTotal").textContent = usd(svc.precio);
    id("stepDia")?.classList.toggle("done", !!fSel);
    id("stepHora")?.classList.toggle("done", !!hSel);
    id("stepSvc")?.classList.add("done");
    id("stepNombre")?.classList.toggle("done", id("nombreCli").value.trim().length > 2);
    if (fSel && hSel) { const s = semana.find(x => x.fecha === fSel); txt.innerHTML = `${s.dow} ${s.num} ${s.mes} · <em>${hSel}</em> · ${svc.nombre}`; r.dataset.empty = "false"; }
    else { txt.textContent = "Elige día y hora"; r.dataset.empty = "true"; }
    validar();
  }
  function validar() { const b = id("btnConfirmar"); if (b) b.disabled = enviando || !(conectado && fSel && hSel && id("nombreCli").value.trim().length > 2); }

  async function reservar() {
    if (enviando) return;
    const nombre = id("nombreCli").value.trim(), svc = SERVICIOS[svcSel], btn = id("btnConfirmar");
    const lbl = btn.querySelector(".btn__label");
    enviando = true; btn.disabled = true;
    lbl.innerHTML = '<span class="spinner dark"></span> Apartando…';
    const docId = `${fSel}_${hSel.replace(' ','')}`;
    try {
      await fs.runTransaction(db, async (tx) => {
        const ref = fs.doc(db, CITAS, docId);
        const snap = await tx.get(ref);
        if (snap.exists()) throw { code: "ocupado" };
        tx.set(ref, { nombre, fecha: fSel, hora: hSel, servicio: svc.nombre, precio: svc.precio, creado: fs.serverTimestamp() });
      });
      abrirExito(nombre, svc);
    } catch (e) {
      if (e && e.code === "ocupado") { showToast("Alguien tomó ese horario. Elige otro.", true); hSel = ""; renderHoras(); renderResumen(); }
      else { console.error(e); showToast("No se pudo guardar. Revisa tu conexión e intenta de nuevo.", true); }
    } finally {
      enviando = false;
      lbl.textContent = "Confirmar cita";
      validar();
    }
  }
  function abrirExito(nombre, svc) {
    const s = semana.find(x => x.fecha === fSel);
    const safe = document.createElement("div"); safe.textContent = nombre;
    id("successDet").innerHTML = `${safe.innerHTML}<br><em>${s.dow} ${s.num} ${s.mes}</em> a las <em>${hSel}</em><br>${svc.nombre} · <em>${usd(svc.precio)}</em>`;
    const [y,m,d] = fSel.split("-");
    const msg = `¡Hola Chichi Barber! Reservé mi cita:\n\n${nombre}\n${d}/${m}/${y} a las ${hSel}\n${svc.nombre} (${usd(svc.precio)})\n\nAdjunto comprobante de Pago Móvil.`;
    id("btnWaComprobante").href = `https://wa.me/${WA_NUM}?text=${encodeURIComponent(msg)}`;
    id("successModal").classList.add("open");
    id("btnWaComprobante").focus();
  }
  function cerrarExito() { id("successModal").classList.remove("open"); hSel = ""; id("nombreCli").value = ""; renderAll(); }

  const selectSvc = (key) => {
    svcSel = key;
    $$(".svc-opt").forEach(x => { const on = x.dataset.svc === key; x.classList.toggle("is-sel", on); x.setAttribute("aria-checked", on); });
    renderResumen();
  };

  id("btnConfirmar").onclick = reservar;
  id("nombreCli").oninput = renderResumen;
  // "Listo" en el teclado del móvil: cierra el teclado y deja a la vista el botón de confirmar
  id("nombreCli").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); e.target.blur();
    id("btnConfirmar").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  id("successClose").onclick = cerrarExito;
  id("successModal").addEventListener("click", (e) => { if (e.target.id === "successModal") cerrarExito(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && id("successModal").classList.contains("open")) cerrarExito(); });
  $$(".svc-opt").forEach((o) => o.onclick = () => selectSvc(o.dataset.svc));
  $$("[data-pick]").forEach((a) => a.addEventListener("click", () => selectSvc(a.dataset.pick)));

  buildSemana(); renderAll(); conectar();
  setInterval(() => { renderHoras(); renderStatus(); renderHero(); }, 60000);
})();
