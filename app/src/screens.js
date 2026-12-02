import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, ScrollView, Pressable, RefreshControl, SectionList } from 'react-native';
import * as API from './api';
import { C, s, Cargando, ErrorVista, Vacio, Fila, Segmentos, Partido, Escudo, Boton } from './ui';
import { useFavoritos } from './storage';

// Hook genérico para cargar datos con estado, error y recarga
function useDatos(fn, deps) {
  const [estado, set] = useState({ cargando: true, datos: null, error: null, refrescando: false });
  const vivo = useRef(true);
  const cargar = useCallback(async (refresco = false) => {
    if (refresco) API.limpiarCache();
    set((e) => ({ ...e, cargando: !refresco && !e.datos, refrescando: refresco, error: null }));
    try {
      const datos = await fn();
      if (vivo.current) set({ cargando: false, datos, error: null, refrescando: false });
    } catch (error) {
      if (vivo.current) set((e) => ({ ...e, cargando: false, error, refrescando: false }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { vivo.current = true; cargar(); return () => { vivo.current = false; }; }, [cargar]);
  return { ...estado, recargar: () => cargar(true), reintentar: () => cargar(false) };
}

const nombreDeporte = (id) => (API.DEPORTES.find((d) => d.Id === id) || {}).Nombre || '';
const iconoDeporte = (id) => (API.DEPORTES.find((d) => d.Id === id) || {}).icono || '🏅';

// ---------------- Competiciones: Deporte → Competición → Categoría → Grupo ----------------

export function DeportesScreen({ nav }) {
  const t = useDatos(() => API.getTemporadaActiva(), []);
  return (
    <ScrollView>
      <Text style={s.seccion}>{t.datos?.Nombre || 'Temporada actual'}</Text>
      {API.DEPORTES.map((d) => (
        <Fila key={d.Id} titulo={d.Nombre} izquierda={<Text style={{ fontSize: 26 }}>{d.icono}</Text>}
          onPress={() => nav.push('Selector', { nivel: 'competicion', ctx: { IdDeporte: d.Id }, titulo: d.Nombre })} />
      ))}
    </ScrollView>
  );
}

export function SelectorScreen({ nav, params }) {
  const { nivel, ctx } = params;
  const d = useDatos(async () => {
    if (nivel === 'competicion') return API.getCompeticiones(ctx.IdDeporte);
    if (nivel === 'categoria') return API.getCategorias(ctx.IdCompeticion);
    return API.getGrupos(ctx);
  }, [nivel, ctx.IdDeporte, ctx.IdCompeticion, ctx.IdCategoria]);

  // Si una competición sólo tiene una categoría, se salta ese paso
  useEffect(() => {
    if (nivel === 'categoria' && d.datos && d.datos.length === 1) {
      const c = d.datos[0];
      nav.replace('Selector', { nivel: 'grupo', ctx: { ...ctx, IdCategoria: c.Id, Categoria: c.Nombre }, titulo: params.titulo });
    }
  }, [d.datos]);

  if (d.cargando) return <Cargando />;
  if (d.error) return <ErrorVista error={d.error} reintentar={d.reintentar} />;
  const items = d.datos || [];
  const onPress = (it) => {
    if (nivel === 'competicion') {
      nav.push('Selector', { nivel: 'categoria', ctx: { ...ctx, IdCompeticion: it.Id, Competicion: it.Nombre }, titulo: it.Nombre });
    } else if (nivel === 'categoria') {
      nav.push('Selector', { nivel: 'grupo', ctx: { ...ctx, IdCategoria: it.Id, Categoria: it.Nombre }, titulo: it.Nombre });
    } else {
      nav.push('Grupo', { ctx: { ...ctx, IdGrupo: it.Id, Grupo: it.Nombre } });
    }
  };
  const etiqueta = { competicion: 'Competiciones', categoria: 'Categorías', grupo: 'Grupos' }[nivel];
  return (
    <FlatList
      data={items}
      keyExtractor={(it) => String(it.Id)}
      ListHeaderComponent={<Text style={s.seccion}>{etiqueta}</Text>}
      ListEmptyComponent={<Vacio texto="No hay datos disponibles todavía." />}
      refreshControl={<RefreshControl refreshing={d.refrescando} onRefresh={d.recargar} />}
      renderItem={({ item }) => <Fila titulo={item.Nombre} onPress={() => onPress(item)} />}
    />
  );
}

const tituloCtx = (ctx) => [ctx.Competicion, ctx.Grupo].filter(Boolean).join(' · ');

// ---------------- Grupo: jornadas (calendario + resultados) y clasificación ----------------

export function GrupoScreen({ nav, params }) {
  const { ctx } = params;
  const [pestana, setPestana] = useState(params.pestana || 'jornadas');
  const abrirEquipo = (e) => nav.push('Equipo', { equipo: e, ctx });
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.suave, { marginHorizontal: 16, marginTop: 10 }]}>
        {iconoDeporte(ctx.IdDeporte)} {nombreDeporte(ctx.IdDeporte)} · {ctx.Categoria || ctx.Competicion}
      </Text>
      <Segmentos valor={pestana} onChange={setPestana}
        opciones={[{ valor: 'jornadas', texto: 'Jornadas' }, { valor: 'clasificacion', texto: 'Clasificación' }]} />
      {pestana === 'jornadas' ? <Jornadas ctx={ctx} onEquipo={abrirEquipo} /> : <Clasificacion ctx={ctx} onEquipo={abrirEquipo} />}
    </View>
  );
}

function Jornadas({ ctx, onEquipo }) {
  const [idJornada, setIdJornada] = useState(0);
  const [lista, setLista] = useState([]);
  const d = useDatos(() => API.getJornada(ctx, idJornada), [ctx.IdGrupo, idJornada]);
  const scroll = useRef(null);

  useEffect(() => { if (d.datos?.jornadas?.length) setLista(d.datos.jornadas); }, [d.datos]);
  const actual = d.datos?.jornada;

  useEffect(() => {
    if (!actual || !lista.length || !scroll.current) return;
    const i = lista.findIndex((j) => j.Id === actual.Id);
    if (i > 2) setTimeout(() => scroll.current?.scrollTo({ x: (i - 2) * 68, animated: true }), 50);
  }, [actual?.Id, lista.length]);

  const partidos = useMemo(() => [...(actual?.Enfrentamientos || [])]
    .sort((a, b) => String(a.FechaHora).localeCompare(String(b.FechaHora))), [actual]);

  return (
    <View style={{ flex: 1 }}>
      {lista.length > 0 && (
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 6 }}>
          {lista.map((j) => {
            const activa = actual && j.Id === actual.Id;
            return (
              <Pressable key={j.Id} onPress={() => setIdJornada(j.Id)}
                style={{ width: 60, marginHorizontal: 4, paddingVertical: 6, borderRadius: 10, alignItems: 'center', backgroundColor: activa ? C.primario : C.tarjeta }}>
                <Text style={{ fontWeight: '700', color: activa ? '#fff' : C.texto }}>J{j.NumeroJornada}</Text>
                <Text style={{ fontSize: 10, color: activa ? '#dfe6f5' : C.suave }}>{API.fecha(j.Fecha).slice(4)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {d.cargando ? <Cargando /> : d.error ? <ErrorVista error={d.error} reintentar={d.reintentar} /> : (
        <FlatList
          data={partidos}
          keyExtractor={(p) => String(p.Id)}
          ListHeaderComponent={actual ? <Text style={s.seccion}>Jornada {actual.NumeroJornada} · {API.fecha(actual.Fecha)}</Text> : null}
          ListEmptyComponent={<Vacio texto="No hay partidos en esta jornada." />}
          refreshControl={<RefreshControl refreshing={d.refrescando} onRefresh={d.recargar} />}
          renderItem={({ item }) => <Partido p={item} onEquipo={onEquipo} />}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      )}
    </View>
  );
}

function Clasificacion({ ctx, onEquipo, resaltar }) {
  const d = useDatos(() => API.getClasificacion(ctx), [ctx.IdGrupo]);
  if (d.cargando) return <Cargando />;
  if (d.error) return <ErrorVista error={d.error} reintentar={d.reintentar} />;
  const filas = d.datos?.filas || [];
  const hayEmpates = filas.some((f) => f.Empatados > 0) || ctx.IdDeporte === 2;
  const col = (t, w = 30, bold) => <Text style={{ width: w, textAlign: 'center', fontSize: 13, fontWeight: bold ? '700' : '400', color: C.texto }}>{t}</Text>;
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={d.refrescando} onRefresh={d.recargar} />}>
      <View style={[s.tarjeta, { padding: 0, overflow: 'hidden' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, backgroundColor: C.primario }}>
          <Text style={{ width: 24, color: '#fff', fontWeight: '700' }}>#</Text>
          <Text style={{ flex: 1, color: '#fff', fontWeight: '700' }}>Equipo</Text>
          {['PJ', 'G', ...(hayEmpates ? ['E'] : []), 'P', 'Dif', 'Pts'].map((h) => (
            <Text key={h} style={{ width: h === 'Dif' ? 38 : 30, textAlign: 'center', color: '#fff', fontWeight: '700', fontSize: 12 }}>{h}</Text>
          ))}
        </View>
        {filas.length === 0 && <Vacio texto="Clasificación aún no disponible." />}
        {filas.map((f, i) => (
          <Pressable key={f.IdEquipo} onPress={() => onEquipo && onEquipo({ IdEquipo: f.IdEquipo, Equipo: f.Equipo, URLEscudo: f.URLEscudo })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8,
              backgroundColor: resaltar === f.IdEquipo ? '#FFF6DB' : i % 2 ? '#FAFBFD' : '#fff' }}>
            <Text style={{ width: 24, fontWeight: '700', color: C.suave }}>{f.Posicion}</Text>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Escudo url={f.URLEscudo} size={22} />
              <Text numberOfLines={2} style={{ flex: 1, fontSize: 13, color: C.texto, fontWeight: resaltar === f.IdEquipo ? '700' : '500' }}>{f.Equipo}</Text>
            </View>
            {col(f.Disputados)}{col(f.Ganados)}{hayEmpates ? col(f.Empatados) : null}{col(f.Perdidos)}
            {col(f.Diferencia > 0 ? `+${f.Diferencia}` : f.Diferencia, 38)}{col(f.Puntos, 30, true)}
          </Pressable>
        ))}
      </View>
      <Text style={[s.suave, { marginHorizontal: 16, marginBottom: 24 }]}>
        PJ jugados · G ganados{hayEmpates ? ' · E empatados' : ''} · P perdidos · Dif tantos a favor − en contra
      </Text>
    </ScrollView>
  );
}

// ---------------- Equipo ----------------

export function EquipoScreen({ nav, params }) {
  const { equipo, ctx } = params;
  const { esFavorito, alternar } = useFavoritos();
  const fav = esFavorito(equipo.IdEquipo);
  const [pestana, setPestana] = useState('partidos');
  const d = useDatos(() => API.getPartidosEquipo(ctx, equipo.IdEquipo), [ctx.IdGrupo, equipo.IdEquipo]);

  const secciones = useMemo(() => {
    const ps = d.datos || [];
    const jugados = ps.filter(API.estaJugado).reverse();
    const proximos = ps.filter((p) => !API.estaJugado(p));
    return [
      ...(proximos.length ? [{ title: 'Próximos partidos', data: proximos }] : []),
      ...(jugados.length ? [{ title: 'Resultados', data: jugados }] : []),
    ];
  }, [d.datos]);

  const balance = useMemo(() => {
    let g = 0, e = 0, p = 0;
    (d.datos || []).filter(API.estaJugado).forEach((x) => {
      const local = x.IdEquipoLocal === equipo.IdEquipo;
      const a = local ? x.ResultadoEquipoLocal : x.ResultadoEquipoVisitante;
      const b = local ? x.ResultadoEquipoVisitante : x.ResultadoEquipoLocal;
      if (a > b) g++; else if (a < b) p++; else e++;
    });
    return { g, e, p };
  }, [d.datos]);

  const otroEquipo = (e) => { if (e.IdEquipo !== equipo.IdEquipo) nav.push('Equipo', { equipo: e, ctx }); };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, backgroundColor: C.tarjeta }}>
        <Escudo url={equipo.URLEscudo} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={s.titulo}>{equipo.Equipo}</Text>
          <Text style={s.suave}>{iconoDeporte(ctx.IdDeporte)} {nombreDeporte(ctx.IdDeporte)} · {tituloCtx(ctx)}</Text>
          {d.datos && <Text style={[s.suave, { marginTop: 2 }]}>{balance.g}G · {balance.e ? `${balance.e}E · ` : ''}{balance.p}P</Text>}
        </View>
        <Pressable hitSlop={12} onPress={() => alternar({ IdEquipo: equipo.IdEquipo, Equipo: equipo.Equipo, URLEscudo: equipo.URLEscudo, ctx })}>
          <Text style={{ fontSize: 30, color: fav ? C.acento : C.linea }}>{fav ? '★' : '☆'}</Text>
        </Pressable>
      </View>
      <Segmentos valor={pestana} onChange={setPestana}
        opciones={[{ valor: 'partidos', texto: 'Partidos' }, { valor: 'clasificacion', texto: 'Clasificación' }]} />
      {pestana === 'clasificacion' ? (
        <Clasificacion ctx={ctx} resaltar={equipo.IdEquipo} onEquipo={otroEquipo} />
      ) : d.cargando ? <Cargando texto="Cargando calendario del equipo…" /> : d.error ? <ErrorVista error={d.error} reintentar={d.reintentar} /> : (
        <SectionList
          sections={secciones}
          keyExtractor={(p) => String(p.Id)}
          renderSectionHeader={({ section }) => <Text style={s.seccion}>{section.title}</Text>}
          renderItem={({ item }) => <Partido p={item} resaltar={equipo.IdEquipo} onEquipo={otroEquipo} mostrarJornada />}
          ListEmptyComponent={<Vacio texto="Este equipo aún no tiene partidos programados." />}
          refreshControl={<RefreshControl refreshing={d.refrescando} onRefresh={d.recargar} />}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      )}
    </View>
  );
}

// ---------------- Mis equipos (favoritos) ----------------

function ResumenFavorito({ fav, onPress }) {
  const d = useDatos(() => API.getPartidosEquipo(fav.ctx, fav.IdEquipo), [fav.IdEquipo]);
  const ps = d.datos || [];
  const ultimo = [...ps].filter(API.estaJugado).pop();
  const proximo = ps.find((p) => !API.estaJugado(p));
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.tarjeta, pressed && { opacity: 0.8 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <Escudo url={fav.URLEscudo} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={[s.titulo, { fontSize: 15 }]}>{fav.Equipo}</Text>
          <Text style={s.suave}>{iconoDeporte(fav.ctx.IdDeporte)} {tituloCtx(fav.ctx)}</Text>
        </View>
        <Text style={s.chevron}>›</Text>
      </View>
      {d.cargando ? <Text style={s.suave}>Cargando…</Text> : d.error ? <Text style={s.suave}>No se pudo actualizar</Text> : (
        <View style={{ gap: 4 }}>
          {proximo && <Linea etiqueta="Próximo" p={proximo} yo={fav.IdEquipo} />}
          {ultimo && <Linea etiqueta="Último" p={ultimo} yo={fav.IdEquipo} jugado />}
          {!proximo && !ultimo && <Text style={s.suave}>Sin partidos programados</Text>}
        </View>
      )}
    </Pressable>
  );
}

function Linea({ etiqueta, p, yo, jugado }) {
  const local = p.IdEquipoLocal === yo;
  const rival = local ? p.EquipoVisitante : p.EquipoLocal;
  let txt, color = C.texto;
  if (jugado) {
    const a = local ? p.ResultadoEquipoLocal : p.ResultadoEquipoVisitante;
    const b = local ? p.ResultadoEquipoVisitante : p.ResultadoEquipoLocal;
    color = a > b ? C.gana : a < b ? C.pierde : C.empata;
    txt = `${a > b ? 'G' : a < b ? 'P' : 'E'} ${a}-${b}`;
  } else {
    txt = `${API.fecha(p.FechaHora || p.FechaJornada)} ${API.hora(p.FechaHora)}`;
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ width: 62, fontSize: 12, color: C.suave, fontWeight: '600' }}>{etiqueta.toUpperCase()}</Text>
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: C.texto }}>{local ? 'vs ' : '@ '}{rival}</Text>
      <Text style={{ fontSize: 13, fontWeight: '700', color }}>{txt}</Text>
    </View>
  );
}

export function MisEquiposScreen({ nav, irACompeticiones }) {
  const { favoritos } = useFavoritos();
  if (!favoritos.length) {
    return (
      <View style={s.centro}>
        <Text style={{ fontSize: 48 }}>⭐</Text>
        <Text style={s.titulo}>Sigue a tus equipos</Text>
        <Text style={[s.suave, { textAlign: 'center', marginBottom: 12 }]}>
          Busca tu equipo en Competiciones y pulsa la estrella. Aquí verás su próximo partido y su último resultado.
        </Text>
        <Boton texto="Buscar mi equipo" onPress={irACompeticiones} />
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
      {favoritos.map((f) => (
        <ResumenFavorito key={f.IdEquipo} fav={f} onPress={() => nav.push('Equipo', { equipo: f, ctx: f.ctx })} />
      ))}
    </ScrollView>
  );
}
