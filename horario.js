/* =========================================================
   CHICHI BARBER — horarios y precios (fuente única)
   Lo usan index.html (main.js) y admin.html.
   Para una temporada nueva, agrega un bloque en TEMPORADAS.
   Todas las fechas son "AAAA-MM-DD" en hora de Venezuela.
   ========================================================= */
(function () {
  /* Horario y precios de siempre */
  const NORMAL = {
    desde: 11, hasta: 23,                         // primer y último turno (hora 24h)
    precios: { corte: 7, barba: 1, combo: 8 },
    diasTxt: "Lun – Sáb",
  };

  /* Temporadas especiales (vencen solas al pasar "fin") */
  const TEMPORADAS = [
    {
      nombre: "Diciembre",
      inicio: "2026-12-01", fin: "2026-12-31",
      desde: 6, hasta: 24,                        // 6 AM … 12 AM (medianoche)
      precios: { corte: 8, barba: 2, combo: 10 },
      domingosAbiertos: ["2026-12-20", "2026-12-27"],
      reservarHasta: "2026-12-31",                // se puede apartar desde ya hasta esta fecha
      destacarDesde: "2026-12-20",                // la "última semana" que se llena primero
      diasTxt: "Diciembre",
    },
  ];

  const SERVICIOS = {
    corte: "Corte de Cabello",
    barba: "Arreglo de Barba",
    combo: "Corte + Barba",
  };

  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const aDate = (f) => { const [y, m, d] = f.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDias = (f, n) => { const d = aDate(f); d.setDate(d.getDate() + n); return fmt(d); };
  const nowVE = () => new Date(Date.now() + new Date().getTimezoneOffset() * 60000 - 4 * 3600000);
  const hoy = () => fmt(nowVE());

  /* 6 → "6 AM", 12 → "12 PM", 24 → "12 AM" */
  const etiqueta = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 || h === 24 ? "AM" : "PM"}`;
  /* "12 AM" → 24 (medianoche al final del día), "12 PM" → 12 */
  const hora = (t) => {
    const [n, ap] = t.split(" "); const v = Number(n);
    if (ap === "AM") return v === 12 ? 24 : v;
    return v === 12 ? 12 : v + 12;
  };

  const temporada = (f) => TEMPORADAS.find((t) => f >= t.inicio && f <= t.fin) || null;

  function reglas(f) {
    const t = temporada(f);
    const r = t || NORMAL;
    const turnos = [];
    for (let h = r.desde; h <= r.hasta; h++) turnos.push(etiqueta(h));
    const domingo = aDate(f).getDay() === 0;
    const abierto = !domingo || !!(t && t.domingosAbiertos && t.domingosAbiertos.includes(f));
    return {
      temporada: t, abierto, turnos,
      desde: r.desde, hasta: r.hasta,
      precios: r.precios,
      horarioTxt: `${etiqueta(r.desde)} – ${etiqueta(r.hasta)}`,
      horarioCorto: `${etiqueta(r.desde).replace(" ", "")}–${etiqueta(r.hasta).replace(" ", "")}`,
      diasTxt: r.diasTxt,
    };
  }

  /* Temporada que se está promocionando hoy (para avisos y reservas anticipadas) */
  const temporadaActiva = (h = hoy()) => TEMPORADAS.find((t) => h <= (t.reservarHasta || t.fin) && h >= addDias(t.inicio, -30)) || null;

  /* Días abiertos para reservar: al menos `minimo` días, y en temporada hasta `reservarHasta` */
  function ventana(minimo = 6, h = hoy()) {
    const t = temporadaActiva(h);
    const hasta = t && t.reservarHasta ? t.reservarHasta : null;
    const dias = [];
    for (let i = 0, f = h; i < 60; i++, f = addDias(f, 1)) {
      if (dias.length >= minimo && (!hasta || f > hasta)) break;
      if (reglas(f).abierto) dias.push(f);
    }
    return dias;
  }

  window.CB_HORARIO = { NORMAL, TEMPORADAS, SERVICIOS, reglas, ventana, temporadaActiva, etiqueta, hora, fmt, aDate, addDias, nowVE, hoy };
})();
