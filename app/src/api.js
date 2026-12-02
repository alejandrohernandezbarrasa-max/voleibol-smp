// Capa de datos: habla con las APIs públicas de juegosdeportivos.ecmadrid.org
// (las mismas que usa su web). En una app nativa no hay restricción CORS.

export const BASE = 'https://juegosdeportivos.ecmadrid.org';

export const DEPORTES = [
  { Id: 1, Nombre: 'Baloncesto', icono: '🏀' },
  { Id: 2, Nombre: 'Fútbol sala', icono: '⚽' },
  { Id: 3, Nombre: 'Voleibol', icono: '🏐' },
];

const TEMPORADA_POR_DEFECTO = 12; // TEMPORADA 2026-2027

const cache = new Map();
const CACHE_MS = 2 * 60 * 1000;

async function getRaw(path, { useCache = true } = {}) {
  const url = BASE + path;
  const hit = cache.get(url);
  if (useCache && hit && Date.now() - hit.t < CACHE_MS) return hit.v;
  const res = await fetch(url, { headers: { Accept: 'application/json, text/plain, */*' } });
  if (!res.ok) throw new Error(`Error ${res.status} al consultar EC Madrid`);
  let v = await res.text();
  // Algunas respuestas vienen como JSON dentro de un string JSON
  for (let i = 0; i < 2 && typeof v === 'string'; i++) {
    try { v = JSON.parse(v); } catch { break; }
  }
  cache.set(url, { t: Date.now(), v });
  return v;
}

const qs = (o) =>
  Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

const soloReales = (r) => ((r && r.data) || []).filter((x) => x && x.Id > 0);

export function limpiarCache() { cache.clear(); }

// Lee la temporada activa de la propia web; si falla, usa la de por defecto.
let temporadaActiva = null;
export async function getTemporadaActiva() {
  if (temporadaActiva) return temporadaActiva;
  try {
    const res = await fetch(BASE + '/Calendarios/CalendarioTemporada');
    const html = await res.text();
    const m = html.match(/"Id":(\d+),"Nombre":"(TEMPORADA[^"]*)"[^}]*?"Activa":true/);
    temporadaActiva = m ? { Id: Number(m[1]), Nombre: m[2] } : { Id: TEMPORADA_POR_DEFECTO, Nombre: '' };
  } catch {
    temporadaActiva = { Id: TEMPORADA_POR_DEFECTO, Nombre: '' };
  }
  return temporadaActiva;
}

export async function getCompeticiones(idDeporte) {
  const t = await getTemporadaActiva();
  const r = await getRaw('/api/CompeticionesPorDeporte?action=ObtenerCompeticionesDeporteListado&' +
    qs({ IdDeporte: idDeporte, IdTemporada: t.Id, elementoTodas: false, soloActivas: true }));
  return soloReales(r);
}

export async function getCategorias(idCompeticion) {
  const r = await getRaw('/api/CategoriasPorCompeticion?action=ObtenerCategoriasCompeticionListado&' +
    qs({ IdCompeticion: idCompeticion, elementoTodas: false }));
  return soloReales(r);
}

export async function getGrupos({ IdDeporte, IdCompeticion, IdCategoria }) {
  const r = await getRaw('/api/GruposPorCategoria?action=ObtenerGruposCategoriaListado&' +
    qs({ IdCategoria, IdCompeticion, IdDeporte, elementoTodos: false }));
  return soloReales(r);
}

// Devuelve { jornada (con Enfrentamientos), previous, next, jornadas:[{Id,NumeroJornada,Fecha}] }
// idJornada = 0 -> jornada actual
export async function getJornada(ctx, idJornada = 0, opts) {
  return getRaw('/Calendarios/ObtenerDatosJornadaGrupo?' + qs({
    IdDeporte: ctx.IdDeporte, IdCompeticion: ctx.IdCompeticion, IdCategoria: ctx.IdCategoria,
    IdGrupo: ctx.IdGrupo, IdJornada: idJornada, IdEquipo: 0,
  }), opts);
}

async function getPartidosJornada(ctx, idJornada, idEquipo = 0, opts) {
  const r = await getRaw('/api/JornadaEnfrentamientosPorGrupo?action=ObtenerEnfrentamientosGrupoListado&' + qs({
    IdDeporte: ctx.IdDeporte, IdCompeticion: ctx.IdCompeticion, IdCategoria: ctx.IdCategoria,
    IdGrupo: ctx.IdGrupo, IdJornada: idJornada, IdEquipo: idEquipo,
  }), opts);
  return (r && r.data) || [];
}

// Clasificación del grupo (idJornada = 0 -> la más reciente)
export async function getClasificacion(ctx, idJornada = 0, opts) {
  const r = await getRaw('/Clasificaciones/ObtenerClasificacionJornadaGrupo?' + qs({
    IdGrupo: ctx.IdGrupo, IdJornada: idJornada, IdDeporte: ctx.IdDeporte, IdEquipo: 0,
  }), opts);
  const filas = (r && r.clasificacionJornada) || [];
  return { filas: [...filas].sort((a, b) => a.Posicion - b.Posicion), jornada: r && r.jornada };
}

async function enParalelo(items, limite, fn) {
  const out = new Array(items.length);
  let i = 0;
  const trabajadores = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  });
  await Promise.all(trabajadores);
  return out;
}

// Todos los partidos de la temporada de un equipo dentro de su grupo
export async function getPartidosEquipo(ctx, idEquipo, opts) {
  const base = await getJornada(ctx, 0, opts);
  const jornadas = (base && base.jornadas) || [];
  const listas = await enParalelo(jornadas, 4, (j) => getPartidosJornada(ctx, j.Id, idEquipo, opts).catch(() => []));
  return listas.flat().sort((a, b) => (a.NumeroJornada - b.NumeroJornada) || String(a.FechaHora).localeCompare(String(b.FechaHora)));
}

// ---------- utilidades de presentación ----------

export const escudo = (url) => BASE + (url && url !== '' ? encodeURI(url) : '/Content/images/NoEscudo.png');

export function estaJugado(p) {
  return (p.IdEquipoGanador > 0) || /disputado/i.test(p.EstadoPartido || '') ||
    (p.ResultadoEquipoLocal || 0) + (p.ResultadoEquipoVisitante || 0) > 0;
}

export function estadoEspecial(p) {
  const e = p.EstadoPartido || '';
  if (!e || /pendiente de jugar/i.test(e) || /disputado sin incidencias/i.test(e)) return null;
  return e.replace(/\s+/g, ' ');
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function fecha(iso) {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;
}

export function hora(iso) {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (d.getHours() === 0 && d.getMinutes() === 0) return '--:--'; // 00:00 = sin designar
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function parciales(p) {
  return [1, 2, 3, 4, 5].map((n) => p['ResultadoParcial' + n]).filter((x) => x && String(x).trim() !== '');
}

export function lugar(p) {
  const c = p.CampoJuego || {};
  return {
    nombre: c.Nombre || p.Campo || '',
    direccion: [c.Direccion, c.Municipio].filter(Boolean).join(', '),
    lat: p.Latitud || c.Latitud, lon: p.Longitud || c.Longitud,
  };
}
