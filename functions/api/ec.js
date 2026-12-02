// Intermediario con EC Madrid (Cloudflare Pages Functions).
// EC Madrid solo acepta conexiones desde España y no permite que una web lea sus datos
// directamente. Esta función, publicada junto a la web en Cloudflare, hace la petición
// por la web y guarda la respuesta 15 minutos.
// Uso: /api/ec?ruta=/api/CompeticionesPorDeporte?action=...  (solo rutas permitidas)
// Diagnóstico: /api/ec?prueba=1
const EC = 'https://juegosdeportivos.ecmadrid.org';
const PERMITIDAS = /^\/(api\/(CompeticionesPorDeporte|CategoriasPorCompeticion|GruposPorCategoria|JornadaEnfrentamientosPorGrupo)|Calendarios\/(ObtenerDatosJornadaGrupo|CalendarioTemporada)|Clasificaciones\/ObtenerClasificacionJornadaGrupo)$/;
const RUTA_PRUEBA = '/api/CompeticionesPorDeporte?action=ObtenerCompeticionesDeporteListado&IdDeporte=3&IdTemporada=12&elementoTodas=false&soloActivas=true';

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const prueba = url.searchParams.has('prueba');
  const ruta = prueba ? RUTA_PRUEBA : (url.searchParams.get('ruta') || '');
  let destino;
  try { destino = new URL(ruta, EC); } catch { return texto('Ruta no válida', 400); }
  if (destino.origin !== EC || !PERMITIDAS.test(destino.pathname)) return texto('Ruta no permitida', 400);

  const colo = request.cf?.colo || '?';
  const cache = caches.default, clave = new Request(destino.toString());
  if (!prueba) { const guardada = await cache.match(clave); if (guardada) return guardada; }

  const inicio = Date.now();
  let res;
  try {
    res = await fetch(destino.toString(), {
      headers: { Accept: 'application/json, text/plain, */*', 'User-Agent': 'voleibol-smp (horarios del colegio)' },
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return texto(`EC Madrid no responde desde Cloudflare (${colo}): ${e.message}`, 502, colo);
  }
  const cuerpo = await res.text();
  if (prueba) return texto(`EC Madrid responde desde Cloudflare (${colo}) con código ${res.status} en ${Date.now() - inicio} ms. Inicio de la respuesta: ${cuerpo.slice(0, 120)}`, res.ok ? 200 : 502, colo);
  const resp = new Response(cuerpo, { status: res.status, headers: {
    'content-type': res.headers.get('content-type') || 'application/json; charset=utf-8',
    'cache-control': 'private, max-age=900', 'x-colo': colo } });
  if (res.ok) waitUntil(cache.put(clave, new Response(cuerpo, { headers: { 'content-type': resp.headers.get('content-type'), 'cache-control': 'public, max-age=900', 'x-colo': colo } })));
  return resp;
}

const texto = (t, status = 200, colo = '') => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-colo': colo } });
