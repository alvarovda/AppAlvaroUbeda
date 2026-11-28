# Agenda

App web personal para llevar el **horario de clases**, las **tareas y exámenes** y las **rutinas** diarias.
Funciona en el ordenador y en el iPhone (se puede añadir a la pantalla de inicio como una app).

- **Web:** https://alvarovda.github.io/AppAlvaroUbeda/
- **Demo con datos de ejemplo** (no toca tus datos): https://alvarovda.github.io/AppAlvaroUbeda/?demo

## Secciones

| Pestaña | Qué hace |
|---|---|
| **Hoy** | Saludo, el tiempo, nivel, frase del día, exámenes con cuenta atrás, eventos, clases («Ahora», «Siguiente»), rutinas, ánimo y agua, tareas de la semana |
| **Calendario** | Vistas de mes, semana (por horas) y agenda; eventos de uno o varios días, tareas y exámenes |
| **Tareas** | Agrupadas por fecha, con prioridad, búsqueda, filtro por asignatura y plan de estudio automático para exámenes |
| **Horario** | Por días o semana completa en rejilla; asignaturas con su color |
| **Más** | Todo lo demás (abajo) |

### Dentro de «Más»

| Módulo | Qué hace |
|---|---|
| 🔁 Rutinas | Hábitos con sus días, racha 🔥, últimos 7 días y mapa de las últimas 12 semanas |
| ⏱️ Pomodoro | Temporizador de estudio que guarda las sesiones solas, y una ruleta que te dice qué estudiar |
| 🎓 Notas | Calificaciones con peso, media por asignatura y general, y calculadora de «¿qué necesito sacar?» |
| 📊 Estadísticas | Horas de estudio, tareas completadas, cumplimiento de rutinas, ánimo y sueño |
| 🗒️ Apuntes | Notas rápidas por asignatura, con buscador y fijadas |
| 📔 Diario | Ánimo, horas de sueño, vasos de agua y unas líneas del día |
| 💶 Gastos | Gastos e ingresos por mes, categorías y presupuesto |
| ✅ Listas | Listas de la compra, pelis por ver… |
| ⏳ Cuenta atrás | Días que faltan para lo que esperas |
| 🏆 Logros | Nivel, XP y 24 logros desbloqueables |
| ⚙️ Ajustes | Nombre, ciudad, presupuesto, tema claro/oscuro, color, exportar al calendario del móvil (.ics) y copia de seguridad |

## Cómo está hecha

- HTML, CSS y JavaScript sin dependencias que instalar ni paso de compilación.
- **GitHub Pages** publica la web.
- **Supabase** guarda los datos y gestiona el inicio de sesión. Cada tabla tiene seguridad por filas: cada usuario solo puede ver y cambiar lo suyo.
- `sw.js` es un *service worker* que guarda los archivos para que abra rápido.

```
index.html             estructura de la página
styles.css             estilos (modo claro y oscuro automáticos)
js/app.js              pantallas principales, formularios y arranque
js/mas.js              módulos de «Más»
js/core.js             datos, estado y piezas comunes de interfaz
js/utils.js            fechas, formatos y constantes
js/demo.js             datos de ejemplo del modo demo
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
