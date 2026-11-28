# Agenda

App web personal para llevar el **horario de clases**, las **tareas y exámenes** y las **rutinas** diarias.
Funciona en el ordenador y en el iPhone (se puede añadir a la pantalla de inicio como una app).

- **Web:** https://alvarovda.github.io/AppAlvaroUbeda/
- **Demo con datos de ejemplo** (no toca tus datos): https://alvarovda.github.io/AppAlvaroUbeda/?demo

## Secciones

| Pestaña | Qué hace |
|---|---|
| **Hoy** | Clases del día (con «Ahora» y «Siguiente»), próximos exámenes con cuenta atrás, rutinas del día y tareas de la semana |
| **Calendario** | Vista de mes con eventos, tareas y exámenes; toca un día para ver y añadir cosas |
| **Horario** | Horario semanal por días y lista de asignaturas con su color |
| **Tareas** | Tareas, entregas y exámenes agrupados por fecha (atrasadas, hoy, mañana…) |
| **Rutinas** | Hábitos con sus días, racha 🔥 y los últimos 7 días |

## Cómo está hecha

- HTML, CSS y JavaScript sin dependencias que instalar ni paso de compilación.
- **GitHub Pages** publica la web.
- **Supabase** guarda los datos y gestiona el inicio de sesión. Cada tabla tiene seguridad por filas: cada usuario solo puede ver y cambiar lo suyo.
- `sw.js` es un *service worker* que guarda los archivos para que abra rápido.

```
index.html             estructura de la página
styles.css             estilos (modo claro y oscuro automáticos)
js/app.js              toda la lógica
js/config.js           URL y clave pública de Supabase
sw.js                  service worker
manifest.webmanifest   datos para instalarla como app
icons/                 iconos
```

## Instalar en el iPhone

1. Abre la web en **Safari**.
2. Botón **Compartir** → **Añadir a pantalla de inicio**.
3. Abre la app desde el icono y entra con tu cuenta (la app instalada tiene su propia sesión, aparte de Safari).

## Publicar cambios

Cada `git push` a `main` actualiza la web en uno o dos minutos. Si en el iPhone no ves un cambio, cierra la app del todo y vuelve a abrirla.
