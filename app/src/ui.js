import React from 'react';
import { View, Text, Image, Pressable, ActivityIndicator, StyleSheet, Linking, Platform } from 'react-native';
import { escudo, estaJugado, estadoEspecial, fecha, hora, parciales, lugar } from './api';

export const C = {
  primario: '#0B3D91',
  primarioClaro: '#E8EEF9',
  acento: '#F2A900',
  fondo: '#F4F6FA',
  tarjeta: '#FFFFFF',
  texto: '#14213D',
  suave: '#6B7385',
  linea: '#E3E7EF',
  gana: '#1E8E3E',
  pierde: '#C62828',
  empata: '#8A8F9C',
};

export function Escudo({ url, size = 28 }) {
  return (
    <Image source={{ uri: escudo(url) }} style={{ width: size, height: size, borderRadius: 4, backgroundColor: '#fff' }}
      resizeMode="contain" />
  );
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <View style={s.centro}>
      <ActivityIndicator size="large" color={C.primario} />
      <Text style={s.suave}>{texto}</Text>
    </View>
  );
}

export function ErrorVista({ error, reintentar }) {
  return (
    <View style={s.centro}>
      <Text style={[s.titulo, { textAlign: 'center' }]}>No se han podido cargar los datos</Text>
      <Text style={[s.suave, { textAlign: 'center', marginVertical: 8 }]}>{String(error?.message || error)}</Text>
      {reintentar && <Boton texto="Reintentar" onPress={reintentar} />}
    </View>
  );
}

export function Vacio({ texto }) {
  return <View style={s.centro}><Text style={[s.suave, { textAlign: 'center' }]}>{texto}</Text></View>;
}

export function Boton({ texto, onPress, secundario }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.boton, secundario && s.botonSec, pressed && { opacity: 0.7 }]}>
      <Text style={[s.botonTxt, secundario && { color: C.primario }]}>{texto}</Text>
    </Pressable>
  );
}

export function Fila({ titulo, subtitulo, izquierda, derecha, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.fila, pressed && { backgroundColor: C.primarioClaro }]}>
      {izquierda ? <View style={{ marginRight: 12 }}>{izquierda}</View> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.filaTitulo}>{titulo}</Text>
        {subtitulo ? <Text style={s.suave}>{subtitulo}</Text> : null}
      </View>
      {derecha !== undefined ? derecha : <Text style={s.chevron}>›</Text>}
    </Pressable>
  );
}

export function Segmentos({ opciones, valor, onChange }) {
  return (
    <View style={s.segmentos}>
      {opciones.map((o) => (
        <Pressable key={o.valor} onPress={() => onChange(o.valor)}
          style={[s.segmento, valor === o.valor && s.segmentoActivo]}>
          <Text style={[s.segmentoTxt, valor === o.valor && { color: '#fff' }]}>{o.texto}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function abrirMapa(p) {
  const l = lugar(p);
  const q = encodeURIComponent(l.lat && l.lon ? `${l.lat},${l.lon}` : `${l.direccion}`);
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
  Linking.openURL(url).catch(() => {});
}

// Tarjeta de partido. resaltar = IdEquipo propio para colorear G/P
export function Partido({ p, resaltar, onEquipo, mostrarJornada }) {
  const jugado = estaJugado(p);
  const especial = estadoEspecial(p);
  const sets = parciales(p);
  const l = lugar(p);
  let color = C.texto;
  if (resaltar && jugado) {
    const esLocal = p.IdEquipoLocal === resaltar;
    const mio = esLocal ? p.ResultadoEquipoLocal : p.ResultadoEquipoVisitante;
    const suyo = esLocal ? p.ResultadoEquipoVisitante : p.ResultadoEquipoLocal;
    color = mio > suyo ? C.gana : mio < suyo ? C.pierde : C.empata;
  }
  const Equipo = ({ id, nombre, url, gana }) => (
    <Pressable style={s.equipo} onPress={onEquipo ? () => onEquipo({ IdEquipo: id, Equipo: nombre, URLEscudo: url }) : undefined}>
      <Escudo url={url} size={26} />
      <Text numberOfLines={2} style={[s.equipoTxt, gana && { fontWeight: '700' }, resaltar === id && { color: C.primario }]}>{nombre}</Text>
    </Pressable>
  );
  return (
    <View style={s.tarjeta}>
      <View style={s.tarjetaCab}>
        <Text style={s.cabTxt}>
          {mostrarJornada ? `J${p.NumeroJornada} · ` : ''}{fecha(p.FechaHora || p.FechaJornada)}{!jugado ? ` · ${hora(p.FechaHora)}` : ''}
        </Text>
        {especial ? <Text style={s.etiqueta}>{especial}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Equipo id={p.IdEquipoLocal} nombre={p.EquipoLocal} url={p.URLEscudoEquipoLocal} gana={p.IdEquipoGanador === p.IdEquipoLocal} />
          <Equipo id={p.IdEquipoVisitante} nombre={p.EquipoVisitante} url={p.URLEscudoEquipoVisitante} gana={p.IdEquipoGanador === p.IdEquipoVisitante} />
        </View>
        <View style={s.marcador}>
          {jugado ? (
            <>
              <Text style={[s.goles, { color }]}>{p.ResultadoEquipoLocal}</Text>
              <Text style={[s.goles, { color }]}>{p.ResultadoEquipoVisitante}</Text>
            </>
          ) : (
            <Text style={s.hora}>{hora(p.FechaHora)}</Text>
          )}
        </View>
      </View>
      {sets.length > 0 && <Text style={[s.suave, { marginTop: 4 }]}>Parciales: {sets.join('  ·  ')}</Text>}
      {l.nombre ? (
        <Pressable onPress={() => abrirMapa(p)}>
          <Text style={s.lugar} numberOfLines={2}>📍 {l.direccion ? `${l.direccion} · ` : ''}{l.nombre}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  titulo: { fontSize: 17, fontWeight: '700', color: C.texto },
  suave: { fontSize: 13, color: C.suave },
  boton: { backgroundColor: C.primario, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10, alignItems: 'center' },
  botonSec: { backgroundColor: C.primarioClaro },
  botonTxt: { color: '#fff', fontWeight: '600', fontSize: 15 },
  fila: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.tarjeta, paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.linea },
  filaTitulo: { fontSize: 16, color: C.texto, fontWeight: '500' },
  chevron: { fontSize: 24, color: C.suave, marginLeft: 8 },
  segmentos: { flexDirection: 'row', backgroundColor: C.primarioClaro, borderRadius: 10, padding: 3, margin: 12 },
  segmento: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentoActivo: { backgroundColor: C.primario },
  segmentoTxt: { fontWeight: '600', color: C.primario },
  tarjeta: { backgroundColor: C.tarjeta, marginHorizontal: 12, marginVertical: 6, borderRadius: 12, padding: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  tarjetaCab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cabTxt: { fontSize: 12, color: C.suave, fontWeight: '600', textTransform: 'uppercase' },
  etiqueta: { fontSize: 11, color: '#7A4B00', backgroundColor: '#FFF1CC', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  equipo: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 8 },
  equipoTxt: { flex: 1, fontSize: 14, color: C.texto },
  marcador: { width: 56, alignItems: 'center', justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: C.linea, alignSelf: 'stretch' },
  goles: { fontSize: 20, fontWeight: '800', paddingVertical: 4 },
  hora: { fontSize: 16, fontWeight: '700', color: C.primario },
  lugar: { fontSize: 12, color: C.primario, marginTop: 8 },
  seccion: { fontSize: 13, fontWeight: '700', color: C.suave, textTransform: 'uppercase', marginHorizontal: 16, marginTop: 16, marginBottom: 6 },
});
