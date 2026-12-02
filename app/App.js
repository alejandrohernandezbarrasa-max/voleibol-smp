import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, BackHandler, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C } from './src/ui';
import { DeportesScreen, SelectorScreen, GrupoScreen, EquipoScreen, MisEquiposScreen } from './src/screens';

const PANTALLAS = { Deportes: DeportesScreen, Selector: SelectorScreen, Grupo: GrupoScreen, Equipo: EquipoScreen, MisEquipos: MisEquiposScreen };

const RAICES = {
  equipos: { nombre: 'MisEquipos', params: {}, titulo: 'Mis equipos' },
  competiciones: { nombre: 'Deportes', params: {}, titulo: 'EC Madrid Deportes' },
};

function tituloDe(r) {
  if (r.titulo) return r.titulo;
  if (r.params?.titulo) return r.params.titulo;
  if (r.nombre === 'Grupo') return `${r.params.ctx.Competicion} · ${r.params.ctx.Grupo}`;
  if (r.nombre === 'Equipo') return r.params.equipo.Equipo;
  return '';
}

let claveSeq = 0;

export default function App() {
  const [tab, setTab] = useState('equipos');
  const [pilas, setPilas] = useState({
    equipos: [{ ...RAICES.equipos, key: 'r1' }],
    competiciones: [{ ...RAICES.competiciones, key: 'r2' }],
  });
  const pila = pilas[tab];
  const actual = pila[pila.length - 1];

  const nav = useMemo(() => ({
    push: (nombre, params) => setPilas((p) => ({ ...p, [tab]: [...p[tab], { nombre, params, key: 'k' + ++claveSeq }] })),
    replace: (nombre, params) => setPilas((p) => ({ ...p, [tab]: [...p[tab].slice(0, -1), { nombre, params, key: 'k' + ++claveSeq }] })),
    pop: () => setPilas((p) => (p[tab].length > 1 ? { ...p, [tab]: p[tab].slice(0, -1) } : p)),
  }), [tab]);

  // Botón atrás de Android
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pila.length > 1) { nav.pop(); return true; }
      if (tab !== 'equipos') { setTab('equipos'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [pila.length, tab, nav]);

  const Pantalla = PANTALLAS[actual.nombre];

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.primario }}>
        <View style={st.cabecera}>
          {pila.length > 1 ? (
            <Pressable hitSlop={14} onPress={nav.pop} style={st.atras}><Text style={st.atrasTxt}>‹</Text></Pressable>
          ) : <View style={st.atras} />}
          <Text numberOfLines={1} style={st.titulo}>{tituloDe(actual)}</Text>
          <View style={st.atras} />
        </View>
      </SafeAreaView>
      <View style={{ flex: 1, backgroundColor: C.fondo }}>
        <Pantalla key={actual.key} nav={nav} params={actual.params || {}} irACompeticiones={() => setTab('competiciones')} />
      </View>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: '#fff' }}>
        <View style={st.tabs}>
          {[['equipos', '⭐', 'Mis equipos'], ['competiciones', '🏆', 'Competiciones']].map(([id, ic, txt]) => (
            <Pressable key={id} style={st.tab}
              onPress={() => (id === tab
                ? setPilas((p) => ({ ...p, [id]: p[id].slice(0, 1) }))   // tocar la pestaña activa vuelve al inicio
                : setTab(id))}>
              <Text style={{ fontSize: 20, opacity: id === tab ? 1 : 0.5 }}>{ic}</Text>
              <Text style={[st.tabTxt, id === tab && { color: C.primario, fontWeight: '700' }]}>{txt}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  cabecera: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: C.primario, paddingHorizontal: 8 },
  atras: { width: 40, alignItems: 'center' },
  atrasTxt: { color: '#fff', fontSize: 34, lineHeight: 36, fontWeight: '300' },
  titulo: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.linea },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  tabTxt: { fontSize: 11, color: C.suave, marginTop: 2 },
});
