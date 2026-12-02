// Descarga de juegosdeportivos.ecmadrid.org los horarios, resultados y clasificaciones
// de los grupos de voleibol en los que juega el Santa María del Pilar y los guarda en
// docs/datos.json, que es lo que lee la web.
//
// Uso: node scripts/actualizar-datos.mjs
// Solo reescribe datos.json si algo ha cambiado. Si EC Madrid falla o devuelve datos
// incompletos, deja el archivo anterior tal cual y termina con error.

import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://juegosdeportivos.ecmadrid.org';
const ID_DEPORTE = 3; // voleibol
const TEMPORADA_POR_DEFECTO = 12; // 2026-2027
const SALIDA = new URL('../docs/datos.json', import.meta.url);
const ES_NUESTRO = (n) => /SANTA MAR[IÍ]A DEL PILAR/i.test(n || '');
const ZONA = 'Europe/Madrid';

// ---------- acceso a la API ----------
const qs = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getRaw(path, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(BASE + path, {
        headers: { Accept: 'application/json, text/plain, */*', 'User-Agent': 'voleibol-smp (horarios del colegio)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let v = await res.text();
      for (let k = 0; k < 2 && typeof v === 'string'; k++) { try { v = JSON.parse(v); } catch { break; } }
      return v;
    } catch (e) {
      if (i >= intentos) throw new Error(`${path}: ${e.message}${e.cause ? ' (' + (e.cause.code || e.cause.message || '') + ')' : ''}`);
      await esperar(1500 * i);
    }
  }
}
const reales = (r) => ((r && r.data) || []).filter((x) => x && x.Id > 0);

async function enParalelo(items, limite, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

async function temporadaActiva(get) {
  try {
    const res = await fetch(BASE + '/Calendarios/CalendarioTemporada', { signal: AbortSignal.timeout(30000) });
    const m = (await res.text()).match(/"Id":(\d+),"Nombre":"(TEMPORADA[^"]*)"[^}]*?"Activa":true/);
    if (m) return Number(m[1]);
  } catch {}
  return TEMPORADA_POR_DEFECTO;
}

// ---------- utilidades ----------
const n0 = (v) => (Number.isFinite(+v) ? +v : 0);

// Fechas: admite "2026-11-14T18:15:00" y "/Date(1731604500000)/". Devuelve {f:'2026-11-14', hm: 1815}
function partesFecha(v) {
  if (!v) return null;
  const ms = /\/Date\((-?\d+)/.exec(String(v));
  if (ms) {
    const d = new Date(+ms[1]);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]));
    return { f: `${p.year}-${p.month}-${p.day}`, hm: (+p.hour % 24) * 100 + +p.minute };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(v));
  return m ? { f: `${m[1]}-${m[2]}-${m[3]}`, hm: m[4] ? +m[4] * 100 + +m[5] : 0 } : null;
}
const yymmdd = (f) => f.slice(2, 4) + f.slice(5, 7) + f.slice(8, 10);
const dias = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);

// Busca un número en una fila de clasificación probando varios nombres de campo
function campo(fila, nombres, patron) {
  for (const n of nombres) if (fila[n] !== undefined && fila[n] !== null) return n0(fila[n]);
  if (patron) { const k = Object.keys(fila).find((x) => patron.test(x)); if (k) return n0(fila[k]); }
  return 0;
}

// ---------- construcción de datos.json ----------
export async function construir(get = getRaw) {
  const idTemp = await temporadaActiva(get);
  const comps = reales(await get('/api/CompeticionesPorDeporte?action=ObtenerCompeticionesDeporteListado&' +
    qs({ IdDeporte: ID_DEPORTE, IdTemporada: idTemp, elementoTodas: false, soloActivas: true })));

  // Todos los grupos de voleibol
  const grupos = [];
  for (const comp of comps) {
    const cats = reales(await get('/api/CategoriasPorCompeticion?action=ObtenerCategoriasCompeticionListado&' +
      qs({ IdCompeticion: comp.Id, elementoTodas: false })));
    for (const cat of cats) {
      const gs = reales(await get('/api/GruposPorCategoria?action=ObtenerGruposCategoriaListado&' +
        qs({ IdCategoria: cat.Id, IdCompeticion: comp.Id, IdDeporte: ID_DEPORTE, elementoTodos: false })));
      for (const g of gs) grupos.push({ ctx: { IdDeporte: ID_DEPORTE, IdCompeticion: comp.Id, IdCategoria: cat.Id, IdGrupo: g.Id }, cat: cat.Nombre, grupo: g.Nombre });
    }
  }
  if (!grupos.length) throw new Error('EC Madrid no ha devuelto ningún grupo de voleibol');

  // Para cada grupo: jornada actual + clasificación; nos quedamos con los del colegio
  const conDatos = await enParalelo(grupos, 4, async (G) => {
    const base = await get('/Calendarios/ObtenerDatosJornadaGrupo?' + qs({ ...G.ctx, IdJornada: 0, IdEquipo: 0 }));
    const clas = await get('/Clasificaciones/ObtenerClasificacionJornadaGrupo?' + qs({ IdGrupo: G.ctx.IdGrupo, IdJornada: 0, IdDeporte: ID_DEPORTE, IdEquipo: 0 }));
    const filas = ((clas && clas.clasificacionJornada) || []).slice().sort((a, b) => a.Posicion - b.Posicion);
    const enf = (base && base.jornada && base.jornada.Enfrentamientos) || [];
    const nombres = [...filas.map((f) => f.Equipo), ...enf.flatMap((p) => [p.EquipoLocal, p.EquipoVisitante])];
    return { ...G, base, filas, nuestro: nombres.some(ES_NUESTRO) };
  });
  const nuestros = conDatos.filter((G) => G.nuestro);
  if (!nuestros.length) throw new Error('No se ha encontrado ningún grupo con equipos del Santa María del Pilar');

  // Tablas compartidas: equipos, escudos, campos y estados
  const equipos = new Map(); const t = []; const ec = [];
  const equipo = (id, nombre, escudo) => {
    if (!(id > 0) || /descansa/i.test(nombre || '')) return -1;
    if (!equipos.has(id)) { equipos.set(id, t.length); t.push(String(nombre || '').trim()); ec.push(''); }
    const i = equipos.get(id);
    if (escudo && !ec[i] && String(escudo).startsWith('/')) ec[i] = String(escudo);
    if (nombre && !t[i]) t[i] = String(nombre).trim();
    return i;
  };
  const campos = new Map(); const c = [['', '', 0, 0]]; campos.set('|', 0);
  const lugar = (p) => {
    const cj = p.CampoJuego || {};
    const nombre = String(cj.Nombre || p.Campo || p.NombreCampo || '').trim();
    const dir = [cj.Direccion || p.Direccion, cj.Municipio || p.Municipio].filter(Boolean).join(', ').trim();
    const k = nombre + '|' + dir;
    if (!campos.has(k)) { campos.set(k, c.length); c.push([nombre, dir, n0(p.Latitud || cj.Latitud), n0(p.Longitud || cj.Longitud)]); }
    return campos.get(k);
  };
  const s = ['Disputado sin Incidencias', 'Pendiente de Jugar'];
  const estado = (e) => { e = String(e || 'Pendiente de Jugar').replace(/\s+/g, ' ').trim(); let i = s.indexOf(e); if (i < 0) { i = s.length; s.push(e); } return i; };

  const g = await enParalelo(nuestros, 3, async (G) => {
    const jornadas = ((G.base && G.base.jornadas) || []).slice().sort((a, b) => a.NumeroJornada - b.NumeroJornada);
    if (!jornadas.length) throw new Error(`${G.cat} ${G.grupo}: sin jornadas`);
    const fechas = jornadas.map((j) => partesFecha(j.Fecha)?.f);
    if (fechas.some((f) => !f)) throw new Error(`${G.cat} ${G.grupo}: jornada sin fecha`);
    const actualId = G.base.jornada && G.base.jornada.Id;
    const actual = Math.max(0, jornadas.findIndex((j) => j.Id === actualId));

    const listas = await enParalelo(jornadas, 3, (j) => get('/api/JornadaEnfrentamientosPorGrupo?action=ObtenerEnfrentamientosGrupoListado&' +
      qs({ ...G.ctx, IdJornada: j.Id, IdEquipo: 0 })).then((r) => (r && r.data) || []));

    const partidos = [];
    listas.forEach((lista, ji) => {
      for (const p of lista) {
        const L = equipo(p.IdEquipoLocal, p.EquipoLocal, p.URLEscudoEquipoLocal);
        const V = equipo(p.IdEquipoVisitante, p.EquipoVisitante, p.URLEscudoEquipoVisitante);
        if (L < 0 && V < 0) continue;
        const fh = partesFecha(p.FechaHora) || partesFecha(p.FechaJornada) || { f: fechas[ji], hm: 0 };
        const desfase = Math.max(-5, Math.min(94, dias(fechas[ji], fh.f)));
        const parc = [1, 2, 3, 4, 5].map((n) => p['ResultadoParcial' + n]).filter((x) => x && String(x).trim()).map((x) => String(x).trim()).join('|');
        partidos.push([ji, (desfase + 5) * 10000 + fh.hm, L, V, n0(p.ResultadoEquipoLocal), n0(p.ResultadoEquipoVisitante),
          estado(L < 0 || V < 0 ? 'Pendiente de Jugar' : p.EstadoPartido), parc, lugar(p)]);
      }
    });

    const clas = G.filas.map((f) => {
      const i = equipo(f.IdEquipo, f.Equipo, f.URLEscudo);
      return [i, campo(f, ['Disputados', 'PJ']), campo(f, ['Ganados', 'G']), campo(f, ['Empatados', 'E']), campo(f, ['Perdidos', 'P']),
        campo(f, ['SetsFavor', 'SetsAFavor', 'AFavor', 'Favor', 'TantosFavor'], /favor/i),
        campo(f, ['SetsContra', 'SetsEnContra', 'EnContra', 'Contra', 'TantosContra'], /contra/i),
        campo(f, ['Puntos', 'Pts'])];
    }).filter((r) => r[0] >= 0);

    return [G.ctx.IdCompeticion, String(G.cat).trim(), G.ctx.IdCategoria, String(G.cat).trim(), String(G.grupo).trim(), actual, fechas.map(yymmdd), partidos, clas];
  });

  const total = g.reduce((n, x) => n + x[7].length, 0);
  if (total === 0) throw new Error('Ningún partido descargado: no se toca datos.json');
  return { t, ec, c, s, g };
}


// ---------- Federadas (Federación de Madrid de Voleibol, fmvoley.com) ----------
const FMV = 'https://intranet.fmvoley.com/api/competiciones/';
const TIPO_FEDERADAS = 1;

async function getFmv(path, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(FMV + path, {
        headers: { Accept: 'application/json', Origin: 'https://fmvoley.com', Referer: 'https://fmvoley.com/', 'User-Agent': 'voleibol-smp (horarios del colegio)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j?.Error?.HasError || j?.error?.hasError) throw new Error(j?.Error?.Message || j?.error?.message || 'error de la API');
      return j.content ?? [];
    } catch (e) {
      if (i >= intentos) throw new Error(`fmvoley ${path}: ${e.message}`);
      await esperar(1500 * i);
    }
  }
}

// Busca en todas las competiciones federadas los grupos con equipos del colegio.
async function descubrirGruposFederados() {
  const comps = Object.values(await getFmv('getCompeticiones?tipoCompeticionId=' + TIPO_FEDERADAS));
  const grupos = [];
  for (const c of comps) {
    for (const d of await getFmv('getCompeticionesTemporada?competicionId=' + c.id)) {
      for (const f of await getFmv('getFasesCompeticion?competicionTemporadaId=' + d.id)) {
        for (const g of await getFmv('getGruposCompeticion?faseId=' + f.id)) {
          grupos.push({ id: +g.id, c: String(c.nombre_comp || '').trim(), d: String(d.nombre || '').trim(), f: String(f.nombre || '').trim(), g: String(g.nombre || '').trim() });
        }
      }
    }
  }
  const marcados = await enParalelo(grupos, 4, async (G) => {
    const cl = await getFmv('getClasificacionGrupo?grupoId=' + G.id).catch(() => []);
    return cl.some((r) => ES_NUESTRO(r.nombre)) ? G : null;
  });
  return marcados.filter(Boolean);
}

const capitaliza = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const nombreDivision = (d) => d.replace(/DIVISIÓN AUT\.?/i, 'División').toLowerCase()
  .replace(/^(\d)ª división (\w)/, (m, n, w) => `${n}ª División ${w.toUpperCase()}`);
const isoDMY = (f) => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(f || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

export async function construirFederadas(anterior) {
  // Los grupos se buscan como mucho una vez al día; entre medias se reutilizan.
  let grupos = anterior?.grupos;
  if (!Array.isArray(grupos) || !grupos.length || !anterior?.buscado || Date.now() - Date.parse(anterior.buscado) > 864e5) {
    grupos = await descubrirGruposFederados();
    anterior = { ...(anterior || {}), buscado: new Date().toISOString() };
  }
  if (!grupos.length) throw new Error('No hay grupos federados con equipos del colegio');

  const t = [], ex = [], idx = new Map(), c = [['', '', 0, 0]], cidx = new Map([['|', 0]]);
  const s = ['Disputado sin Incidencias', 'Pendiente de Jugar'];
  const idEq = (u) => { const m = /[?&]Id=(\d+)/.exec(u || ''); return m ? +m[1] : 0; };
  const equipo = (nombre, img) => {
    if (!nombre || /^\s*descansa/i.test(nombre)) return -1;
    const k = idEq(img) || 'n:' + nombre.trim().toUpperCase();
    if (!idx.has(k)) { idx.set(k, t.length); t.push(nombre.trim().toUpperCase()); ex.push(String(img || '').startsWith('https://') ? img : ''); }
    return idx.get(k);
  };
  const estado = (e) => { let i = s.indexOf(e); if (i < 0) { i = s.length; s.push(e); } return i; };

  const g = [];
  for (const G of grupos) {
    const jor = (await getFmv('getJornadasGrupo?grupoId=' + G.id)).slice().sort((a, b) => a.numero - b.numero);
    if (!jor.length) continue;
    const actual = await getFmv('getJornadaActualGrupo?grupoId=' + G.id).catch(() => null);
    const fechas = jor.map((j) => isoDMY(j.fecha));
    if (fechas.some((f) => !f)) throw new Error(`Federadas ${G.c} ${G.g}: jornada sin fecha`);
    const listas = await enParalelo(jor, 3, (j) => getFmv('getPartidosByJornada?jornadaId=' + j.id));
    const partidos = [];
    listas.forEach((lista, ji) => {
      for (const p of lista) {
        const L = equipo(p.equipo_local, p.img_local), V = equipo(p.equipo_visitante, p.img_visitante);
        if (L < 0 && V < 0) continue;
        const f = isoDMY(p.fecha) || fechas[ji];
        const hm = /^(\d{1,2}):(\d{2})/.exec(String(p.hora || '').trim());
        const desfase = Math.max(-5, Math.min(94, dias(fechas[ji], f)));
        const pista = p.pista && p.pista !== '1' && !/:/.test(p.pista) ? 'Pista ' + p.pista : '';
        const nombre = [p.pabellon, pista].filter(Boolean).join(' · ');
        const k = nombre + '|' + (p.direccion || '');
        if (!cidx.has(k)) { cidx.set(k, c.length); c.push([nombre, p.direccion || '', n0(p.coord1), n0(p.coord2)]); }
        const fin = !!p.finalizado && L >= 0 && V >= 0;
        const e = L < 0 || V < 0 ? 'Pendiente de Jugar' : fin ? 'Disputado sin Incidencias' : p.esAplazado ? 'Aplazado' : 'Pendiente de Jugar';
        const parc = fin ? [1, 2, 3, 4, 5].map((n) => [n0(p['puntos_local_juego_' + n]), n0(p['puntos_visitante_juego_' + n])])
          .filter(([a, b]) => a + b > 0).map((x) => x.join('-')).join('|') : '';
        partidos.push([ji, (desfase + 5) * 10000 + (hm ? +hm[1] * 100 + +hm[2] : 0), L, V,
          fin ? n0(p.sets_local) : 0, fin ? n0(p.sets_visitante) : 0, estado(e), parc, cidx.get(k)]);
      }
    });
    const clas = (await getFmv('getClasificacionGrupo?grupoId=' + G.id)).slice().sort((a, b) => a.posicion - b.posicion)
      .map((r) => [equipo(r.nombre, r.imagen), n0(r.jugados), n0(r.ganados), n0(r.empatados), n0(r.perdidos), n0(r.sets_a_favor), n0(r.sets_en_contra), n0(r.puntos)])
      .filter((r) => r[0] >= 0);
    const ai = Math.max(0, jor.findIndex((j) => j.id == actual?.id));
    const fase = /regular/i.test(G.f) ? '' : ` · ${G.f}`;
    g.push([G.id, 'FEDERADAS', G.id, 'FEDERADAS', `${capitaliza(G.c)} · ${nombreDivision(G.d)}${fase} · Grupo ${G.g}`, ai,
      fechas.map(yymmdd), partidos, clas]);
  }
  if (!g.some((x) => x[7].length)) throw new Error('Federadas: ningún partido descargado');
  return { buscado: anterior.buscado, grupos, t, ex, c, s, g };
}

// ---------- ejecución ----------
async function main() {
  let anterior = null;
  try { anterior = JSON.parse(await readFile(SALIDA, 'utf8')); } catch {}

  // EC Madrid y Federadas van por separado: si una falla, se conserva lo último bueno de esa parte.
  let ec = null, fed = null, errores = [];
  try { ec = await construir(); } catch (e) { errores.push('EC Madrid: ' + e.message); }
  try { fed = await construirFederadas(anterior?.fed); } catch (e) { errores.push('Federadas: ' + e.message); }
  if (!ec && anterior?.g) ec = { t: anterior.t, ec: anterior.ec, c: anterior.c, s: anterior.s, g: anterior.g };
  if (!fed && anterior?.fed) fed = anterior.fed;
  errores.forEach((e) => console.error('Aviso:', e));
  if (!ec && !fed) throw new Error('No se ha podido descargar nada (ni EC Madrid ni la Federación)');
  // Sin datos de EC Madrid, la web usa los que lleva incluidos para esa parte.
  const nuevo = { ...(ec || {}), ...(fed ? { fed } : {}) };
  const comparable = (d) => JSON.stringify({ ...d, f: undefined });
  if (anterior && comparable(anterior) === comparable(nuevo)) {
    console.log('Sin cambios.');
  } else {
    const datos = { f: new Date().toISOString(), ...nuevo };
    await writeFile(SALIDA, JSON.stringify(datos));
    const n = (gs) => (gs || []).reduce((k, x) => k + x[7].length, 0);
    console.log(`datos.json actualizado: EC Madrid ${datos.g?.length || 0} grupos y ${n(datos.g)} partidos; Federadas ${datos.fed?.g.length || 0} grupos y ${n(datos.fed?.g)} partidos.`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
