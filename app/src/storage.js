import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useCallback } from 'react';

const KEY = 'ecm.favoritos.v1';
let favoritos = [];
let cargado = false;
const oyentes = new Set();

async function cargar() {
  if (cargado) return favoritos;
  try { favoritos = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); } catch { favoritos = []; }
  cargado = true;
  return favoritos;
}

async function guardar(lista) {
  favoritos = lista;
  oyentes.forEach((f) => f(lista));
  try { await AsyncStorage.setItem(KEY, JSON.stringify(lista)); } catch {}
}

// equipo = { IdEquipo, Equipo, URLEscudo, ctx:{IdDeporte,IdCompeticion,IdCategoria,IdGrupo}, etiqueta }
export function useFavoritos() {
  const [lista, setLista] = useState(favoritos);
  useEffect(() => {
    oyentes.add(setLista);
    cargar().then(setLista);
    return () => oyentes.delete(setLista);
  }, []);
  const esFavorito = useCallback((id) => lista.some((e) => e.IdEquipo === id), [lista]);
  const alternar = useCallback(async (equipo) => {
    await cargar();
    const ya = favoritos.some((e) => e.IdEquipo === equipo.IdEquipo);
    await guardar(ya ? favoritos.filter((e) => e.IdEquipo !== equipo.IdEquipo) : [...favoritos, equipo]);
  }, []);
  return { favoritos: lista, esFavorito, alternar };
}
