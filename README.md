# Diciembre Colombiano

Aplicación web para explorar canciones tradicionales de diciembre en Colombia, organizadas por celebraciones y reproducirlas mediante el reproductor oficial de YouTube.

## Funcionamiento de la página

Al abrir la aplicación se muestra una página de inicio con accesos a las colecciones musicales. El usuario puede entrar a una celebración, buscar canciones por título o artista y seleccionar una grabación para reproducirla. La reproducción continúa aunque el usuario cambie de colección o vuelva al inicio.

El reproductor ofrece controles para reproducir y pausar, avanzar o retroceder entre canciones, ajustar el volumen y la posición de reproducción, activar el modo aleatorio y repetir una canción. La disponibilidad de cada video depende de YouTube y de las restricciones del video.

Las colecciones disponibles son:

- La Alborada
- Día de las Velitas
- Nochebuena – Niño Dios
- Año Viejo
- Parranda Paisa
- Todo Diciembre

La búsqueda y el filtrado por colección se realizan localmente sobre el catálogo incluido en el proyecto.

## Uso de las APIs y almacenamiento del catálogo

Para construir y verificar el catálogo se utilizó **YouTube Data API v3**, mediante solicitudes HTTP GET a sus recursos de búsqueda (`search.list`) y de detalles de videos (`videos.list`). Estas consultas permitieron encontrar grabaciones y obtener o verificar sus identificadores y metadatos.

Después de preparar el catálogo, la información seleccionada se guardó localmente en `src/data/youtube-catalog.json`. Por eso, durante el uso normal de la aplicación **no se consulta YouTube Data API para cargar el catálogo, buscar canciones ni cambiar de colección**. El contenido se lee desde el archivo local incluido en el proyecto; no se necesita una clave de YouTube Data API para navegarlo.

La reproducción sí utiliza la **YouTube IFrame Player API**, que carga el video desde YouTube cuando el usuario selecciona una canción. Esta API cumple una función distinta: reproduce el video, pero no consulta ni reconstruye el catálogo local.

## Tecnologías

- Svelte 5
- Vite
- JavaScript
- CSS
- YouTube IFrame Player API para la reproducción
- YouTube Data API v3 utilizada durante la preparación del catálogo

## Estructura del proyecto

```text
.
├── index.html
├── public/
│   └── images/                  # Imágenes de las colecciones y recursos visuales
├── src/
│   ├── App.svelte               # Navegación y estado principal de la aplicación
│   ├── app.css                  # Estilos globales
│   ├── main.js                  # Punto de entrada de Svelte
│   ├── components/              # Inicio, navegación, colecciones y reproductor
│   ├── data/
│   │   ├── youtube-catalog.json # Catálogo local de canciones y metadatos
│   │   └── collections.js       # Colecciones y reglas de pertenencia
│   └── lib/                     # Búsqueda, fechas y utilidades de YouTube
├── package.json
└── README.md
```

## Requisitos

- Node.js
- npm
- Conexión a Internet para cargar y reproducir los videos de YouTube

## Instalación y ejecución

Desde la carpeta del proyecto, ejecutar:

```bash
npm install
npm run dev
```

Abrir en el navegador la dirección local que indique Vite, normalmente `http://localhost:5173`.

Para comprobar la compilación de producción:

```bash
npm run build
npm run preview
```

## Consideraciones

- No se requiere una cuenta de YouTube para navegar ni reproducir videos.
- La clave de YouTube Data API no es necesaria para el funcionamiento habitual, porque el catálogo ya está guardado localmente.
- La reproducción depende de la conexión a Internet y de que YouTube permita insertar el video seleccionado.
