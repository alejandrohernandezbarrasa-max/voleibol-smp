# Voleibol Santa María del Pilar

App (iPhone y Android) con horarios, resultados y clasificaciones de los equipos de voleibol del Santa María del Pilar en los Juegos Deportivos de Escuelas Católicas de Madrid.

## Contenido

- `vista-previa/index.html`: prototipo navegable con el diseño acordado (categorías → grupos, jornadas solo del SMP, clasificación, «Mis equipos» con «Buscar mi equipo», ficha de equipo y asistente de ayuda/ideas). Usa una copia de los datos del 2 de diciembre de 2026, con los escudos incluidos. Se abre directamente en el navegador.
- `app/`: proyecto Expo (React Native) que lee los datos en directo de juegosdeportivos.ecmadrid.org. **Pendiente:** pasarle el diseño de la vista previa (ahora es la versión general con todos los deportes). Las instrucciones para probarla y publicarla están en `app/README.md`.

## Pendiente

- Poner el correo real de ayuda/ideas (constante `CORREO` en la vista previa).
- Llevar el diseño de la vista previa a la app Expo.
- Permiso de Escuelas Católicas Madrid para usar sus datos y escudos antes de publicar en las tiendas.
