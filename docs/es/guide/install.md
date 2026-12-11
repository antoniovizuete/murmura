# Instalación

## Requisitos

**macOS**

- Mac con **Apple Silicon** (M1 o posterior). MLX no funciona en Intel.
- macOS 13 o posterior.
- Unos 10 GB libres: el entorno de Python ocupa ~1 GB y cada modelo entre 1 y 4 GB.

**Windows**

- Windows 10 u 11 de 64 bits.
- Una **GPU NVIDIA** con 6 GB de memoria o más (8 GB para los modelos 1.7B) y el driver al día. Sin ella, Murmura funciona con el procesador: va, pero generar tarda varias veces la duración del audio, así que usa los modelos 0.6B.
- Unos 15 GB libres: el entorno de Python con PyTorch ocupa 3–5 GB y cada modelo entre 1 y 4 GB.

En Windows el motor es el paquete oficial [qwen-tts](https://pypi.org/project/qwen-tts/) (PyTorch) en lugar de mlx-audio. Todo funciona igual, salvo que el **streaming** reproduce el audio cuando está completo, no según se genera.

## Descargar

**macOS:** descarga el `.dmg` de la [última versión](https://github.com/antoniovizuete/murmura/releases/latest), ábrelo y arrastra **Murmura** a **Aplicaciones**.

**Windows:** descarga `Murmura_*_x64-setup.exe` de la [última versión](https://github.com/antoniovizuete/murmura/releases/latest) y ejecútalo. El instalador no está firmado, así que SmartScreen avisa la primera vez: pulsa **Más información → Ejecutar de todas formas**.

## Primer arranque: aviso de macOS

Si la versión no está firmada con un certificado de Apple, macOS la bloquea la primera vez («no se puede abrir porque Apple no puede comprobar…»). Para abrirla:

- **Ajustes del Sistema → Privacidad y seguridad →** «Abrir igualmente», o
- en Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Murmura.app
```

Solo hace falta la primera vez.

## Actualizaciones

Desde la versión 0.6, Murmura busca versiones nuevas al arrancar. Si hay una, aparece un aviso arriba: **Actualizar y reiniciar** la descarga, comprueba su firma y reinicia la app. También puedes buscarla a mano en **Ajustes → App**.

Si tienes la 0.5 o una anterior, descarga la nueva versión a mano una única vez.

## Dónde guarda los datos

Todo vive en `~/Library/Application Support/io.github.antoniovizuete.murmura/` (macOS) o `%APPDATA%\io.github.antoniovizuete.murmura\` (Windows):

| Contenido | Ruta |
| --- | --- |
| Voces e historial | `references.db` (SQLite, con el audio dentro) |
| Python y el motor | `python/`, `venv/` |

Los modelos se descargan en la caché de Hugging Face (`~/.cache/huggingface`; en Windows `%USERPROFILE%\.cache\huggingface`).

Para llevar tus voces a otro ordenador, usa **Exportar** e **Importar** en **Voces** (ver [Llevar las voces a otro ordenador](./clone-voice#llevar-las-voces-a-otro-ordenador)).

## Desinstalar

Borra `Murmura.app` (en Windows, desinstálala desde **Configuración → Aplicaciones**) y la carpeta de datos de arriba. Si quieres recuperar espacio de los modelos, borra también los `Qwen3-TTS` de la caché de Hugging Face.
