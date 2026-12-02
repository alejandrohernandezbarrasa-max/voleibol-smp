// Intermediario con EC Madrid para Netlify (Edge Functions).
// EC Madrid solo acepta conexiones desde España y no deja que una web lea sus datos
// directamente. Esta función se ejecuta en el servidor de Netlify más cercano a quien
// visita la web, hace la petición por la web y la guarda 15 minutos.
// Uso: /api/ec?ruta=/api/CompeticionesPorDeporte?action=...  (solo rutas permitidas)
// Diagnóstico: /api/ec?prueba=1
const EC = 'https://juegosdeportivos.ecmadrid.org';
const PERMITIDAS = /^\/(api\/(CompeticionesPorDeporte|CategoriasPorCompeticion|GruposPorCategoria|JornadaEnfrentamientosPorGrupo)|Calendarios\/(ObtenerDatosJornadaGrupo|CalendarioTemporada)|Clasificaciones\/ObtenerClasificacionJornadaGrupo)$/;
const RUTA_PRUEBA = '/api/CompeticionesPorDeporte?action=ObtenerCompeticionesDeporteListado&IdDeporte=3&IdTemporada=12&elementoTodas=false&soloActivas=true';

export default async (request, context) => {
  const url = new URL(request.url);
  const prueba = url.searchParams.has('prueba');
  const ruta = prueba ? RUTA_PRUEBA : (url.searchParams.get('ruta') || '');
  let destino;
  try { destino = new URL(ruta, EC); } catch { return texto('Ruta no válida', 400); }
  if (destino.origin !== EC || !PERMITIDAS.test(destino.pathname)) return texto('Ruta no permitida', 400);

  const donde = [context?.server?.region, context?.geo?.country?.code].filter(Boolean).join(' / ') || '?';
  const inicio = Date.now();
  let res;
  try {
    res = await fetch(destino.toString(), {
      headers: { Accept: 'application/json, text/plain, */*', 'User-Agent': 'voleibol-smp (horarios del colegio)' },
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return texto(`EC Madrid no responde desde Netlify (servidor ${donde}): ${e.message}`, 502);
  }
  const cuerpo = await res.text();
  if (prueba) return texto(`EC Madrid responde desde Netlify (servidor ${donde}) con código ${res.status} en ${Date.now() - inicio} ms. Inicio de la respuesta: ${cuerpo.slice(0, 120)}`, res.ok ? 200 : 502);
  return new Response(cuerpo, { status: res.status, headers: {
    'content-type': res.headers.get('content-type') || 'application/json; charset=utf-8',
    'cache-control': 'public, max-age=900', 'netlify-cdn-cache-control': 'public, s-maxage=900' } });
};

const texto = (t, status = 200) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export const config = { path: '/api/ec', cache: 'manual' };
