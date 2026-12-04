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

  /* ========================================================= Precios y horario visibles ========================================================= */
  const H = window.CB_HORARIO;
  const usd = (n) => '$' + n;
  const DOW = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
  const MESES = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  const MESES_L = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

  function pintarTextos() {
    if (!H) return;
    const r = H.reglas(H.hoy());
    $$("[data-precio]").forEach((el) => { el.textContent = usd(r.precios[el.dataset.precio]); });
    $$("[data-horario]").forEach((el) => { el.textContent = r.horarioTxt; });
    $$("[data-horario-corto]").forEach((el) => { el.textContent = r.horarioCorto; });
    $$("[data-dias]").forEach((el) => { el.textContent = r.diasTxt; });
    // Aviso de temporada: se oculta solo cuando la temporada termina
    const t = H.temporadaActiva();
    $$("[data-temporada]").forEach((el) => { el.hidden = !t; });
    $$("[data-sin-temporada]").forEach((el) => { el.hidden = !!t; });
    const normal = H.NORMAL;
    $$("[data-domingos]").forEach((el) => {
      if (t && t.domingosAbiertos && t.domingosAbiertos.length) {
        const ds = t.domingosAbiertos.map((f) => H.aDate(f).getDate());
        el.textContent = `Domingos ${ds.join(" y ")} abiertos · los demás domingos cerrado`;
      } else el.textContent = "Domingo cerrado";
    });
    $$("[data-horario-normal]").forEach((el) => { el.textContent = `${normal.diasTxt.replace("–", "a")}, ${H.etiqueta(normal.desde)} – ${H.etiqueta(normal.hasta)}`; });
  }
  pintarTextos();

  /* ========================================================= Reservas (Firestore) ========================================================= */
  if (!id("reserva") || !H) return;

  const firebaseConfig = {
    apiKey: "AIzaSyBQp5mklZGHAq6ogwk-8ZSlAFhlDT5DpHI",
    authDomain: "chichibarber-29cc7.firebaseapp.com",
    projectId: "chichibarber-29cc7",
    storageBucket: "chichibarber-29cc7.firebasestorage.app",
    messagingSenderId: "26086335383",
    appId: "1:26086335383:web:cdc9588208bc0f6f45dad2"
  };
  const CITAS = "citas";
  const WA_NUM = "584246783781";

  const turnosDe = (f) => H.reglas(f).turnos;
  const precioDe = (f, svc) => H.reglas(f).precios[svc];

  let fs = null, db = null;
  let citas = [], semana = [], fSel = "", hSel = "", svcSel = "corte", conectado = false, enviando = false;

  function buildSemana() {
    semana = H.ventana(6).map((f) => { const d = H.aDate(f); return { fecha: f, dow: DOW[d.getDay()], num: d.getDate(), mes: MESES[d.getMonth()], m: d.getMonth() }; });
    fSel = semana[0].fecha;
  }

  async function conectar() {
    try {
      const [appMod, fsMod] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js")
      ]);
      fs = fsMod; db = fs.getFirestore(appMod.initializeApp(firebaseConfig));
      // Rango de fechas (sin límite de cantidad de días, a diferencia de "in")
      const q = fs.query(fs.collection(db, CITAS), fs.where("fecha", ">=", H.addDias(semana[0].fecha, -1)), fs.where("fecha", "<=", semana[semana.length - 1].fecha));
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
  const libresDe = (f) => {
    const r = H.reglas(f); if (!r.abierto) return [];
    const esHoy = f === H.hoy(), hAhora = H.nowVE().getHours();
    return r.turnos.filter(t => !(esHoy && H.hora(t) <= hAhora) && !ocupado(f, t));
  };

  function renderAll() { renderDias(); renderHoras(); renderDispo(); renderStatus(); renderSvcPrecios(); renderResumen(); renderHero(); }

  function renderHero() {
    const el = id("heroLiveTxt"); if (!el || !conectado) return;
    const libres = libresDe(H.hoy());
    if (libres.length) el.textContent = libres.length === 1 ? `Hoy queda 1 turno · ${libres[0]}` : `Hoy quedan ${libres.length} turnos · próximo ${libres[0]}`;
    else {
      const sig = semana.find(s => s.fecha !== H.hoy() && libresDe(s.fecha).length);
      el.textContent = sig ? `Hoy ya no hay cupo · aparta para el ${sig.dow} ${sig.num}` : "Escríbenos por WhatsApp para tu cita";
    }
  }

  const MESES_TITULO = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const esMovil = () => matchMedia("(max-width: 920px)").matches;

  function renderDias() {
    const g = id("gridDias"); if (!g) return; g.innerHTML = "";
    const t = H.temporadaActiva();
    const variosMeses = semana.some(s => s.m !== semana[0].m);
    semana.forEach((s, i) => {
      // Título del mes cuando el calendario cruza de un mes a otro
      if (variosMeses && (i === 0 || semana[i - 1].m !== s.m)) {
        const h = document.createElement("p"); h.className = "dia-mes"; h.textContent = MESES_TITULO[s.m]; g.appendChild(h);
      }
      const libres = libresDe(s.fecha).length;
      const el = document.createElement("button");
      el.type = "button";
      const destacado = t && t.destacarDesde && s.fecha >= t.destacarDesde && s.fecha <= t.reservarHasta;
      el.className = "dia-cell" + (s.fecha === fSel ? " is-active" : "") + (destacado ? " is-hot" : "");
      el.dataset.fecha = s.fecha;
      el.setAttribute("aria-pressed", s.fecha === fSel);
      el.setAttribute("aria-label", `${s.dow} ${s.num} ${s.mes}`);
      el.innerHTML = `<span class="dia-dow">${s.dow}</span><span class="dia-num">${s.num}</span><span class="dia-free${libres<=0?' lleno':''}">${conectado ? (libres<=0?'Lleno':libres+' libres') : '·'}</span>`;
      el.onclick = () => {
        fSel = s.fecha; hSel = ""; renderAll();
        // En móvil, lleva directo a las horas del día elegido
        if (esMovil()) id("stepHora")?.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      g.appendChild(el);
    });
    const hint = id("diasHint");
    if (hint) hint.hidden = !t || !t.destacarDesde;
  }
  function centrarDia() {
    const el = document.querySelector("#gridDias .dia-cell.is-active");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function renderHoras() {
    const g = id("gridHoras"); if (!g) return; g.innerHTML = "";
    const hoy = H.hoy(), hAhora = H.nowVE().getHours();
    let disponibles = 0;
    turnosDe(fSel).forEach((t) => {
      const pasado = fSel === hoy && H.hora(t) <= hAhora;
      const oc = ocupado(fSel, t);
      if (pasado) return; // horas ya pasadas: no se muestran
      const el = document.createElement("button");
      el.type = "button";
      if (oc) { el.className = "hora-cell ocupado"; el.disabled = true; el.innerHTML = `<span class="hora-time">${t}</span><span class="hora-tag rojo">Reservado</span>`; }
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
    const total = turnosDe(fSel).length, libres = libresDe(fSel).length;
    const b = id("dispoBadge"); if (b) b.textContent = conectado ? `${libres} de ${total} libres` : "— libres";
  }
  function renderStatus() {
    if (!conectado) return;
    const m = id("bkStatusM"), dt = id("bkStatusDot"); if (!m) return;
    const hoy = H.hoy(), h = H.nowVE().getHours(), r = H.reglas(hoy);
    let slot = null;
    if (r.abierto && h >= r.desde && h <= r.hasta) slot = [hoy, H.etiqueta(h)];
    else if (h === 0) { const ayer = H.addDias(hoy, -1), ra = H.reglas(ayer); if (ra.abierto && ra.hasta === 24) slot = [ayer, "12 AM"]; }
    if (!slot) { m.textContent = "Cerrado ahora · puedes reservar igual"; m.className = "booking__status-m"; dt.className = "status-dot"; return; }
    if (ocupado(slot[0], slot[1])) { m.textContent = "Atendiendo ahora"; m.className = "booking__status-m dorado"; dt.className = "status-dot dorado"; }
    else { m.textContent = "Disponible ahora"; m.className = "booking__status-m verde"; dt.className = "status-dot verde"; }
  }
  function renderSvcPrecios() {
    $$(".svc-opt").forEach((o) => { const p = o.querySelector(".svc-opt-price"); if (p) p.textContent = usd(precioDe(fSel, o.dataset.svc)); });
  }
  function renderResumen() {
    const r = id("resumen"), txt = id("resumenTxt"); if (!r) return;
    const nombreSvc = H.SERVICIOS[svcSel], precio = precioDe(fSel, svcSel);
    id("resumenTotal").textContent = usd(precio);
    id("stepDia")?.classList.toggle("done", !!fSel);
    id("stepHora")?.classList.toggle("done", !!hSel);
    id("stepSvc")?.classList.add("done");
    id("stepNombre")?.classList.toggle("done", id("nombreCli").value.trim().length > 2);
    if (fSel && hSel) { const s = semana.find(x => x.fecha === fSel); txt.innerHTML = `${s.dow} ${s.num} ${s.mes} · <em>${hSel}</em> · ${nombreSvc}`; r.dataset.empty = "false"; }
    else { txt.textContent = "Elige día y hora"; r.dataset.empty = "true"; }
    validar();
  }
  function validar() { const b = id("btnConfirmar"); if (b) b.disabled = enviando || !(conectado && fSel && hSel && id("nombreCli").value.trim().length > 2); }

  async function reservar() {
    if (enviando) return;
    const nombre = id("nombreCli").value.trim(), btn = id("btnConfirmar");
    const svc = { nombre: H.SERVICIOS[svcSel], precio: precioDe(fSel, svcSel) };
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

  /* Enlaces "Aparta del 20 al 31": saltan directo a ese día en el calendario */
  $$("[data-ir-fecha]").forEach((a) => a.addEventListener("click", () => {
    const dia = semana.find(s => s.fecha >= a.dataset.irFecha);
    if (!dia) return;
    fSel = dia.fecha; hSel = ""; renderAll(); setTimeout(centrarDia, 350);
  }));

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
