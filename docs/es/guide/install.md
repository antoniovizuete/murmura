# Instalación

## Requisitos

- Mac con **Apple Silicon** (M1 o posterior). MLX no funciona en Intel.
- macOS 13 o posterior.
- Unos 10 GB libres: el entorno de Python ocupa ~1 GB y cada modelo entre 1 y 4 GB.

## Descargar

1. Descarga el `.dmg` de la [última versión](https://github.com/antoniovizuete/murmura/releases/latest).
2. Ábrelo y arrastra **Murmura** a **Aplicaciones**.

## Primer arranque: aviso de macOS

Si la versión no está firmada con un certificado de Apple, macOS la bloquea la primera vez («no se puede abrir porque Apple no puede comprobar…»). Para abrirla:

- **Ajustes del Sistema → Privacidad y seguridad →** «Abrir igualmente», o
- en Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Murmura.app
```

Solo hace falta la primera vez.

## Actualizaciones

Desde la versión 0.6, Murmura busca versiones nuevas al arrancar. Si hay una, aparece un aviso arriba: **Actualizar y reiniciar** la descarga, comprueba su firma y reinicia la app. También puedes buscarla a mano en **Ajustes → Actualizaciones**.

Si tienes la 0.5 o una anterior, descarga la nueva versión a mano una única vez.

## Dónde guarda los datos

Todo vive en `~/Library/Application Support/io.github.antoniovizuete.murmura/`:

| Contenido | Ruta |
| --- | --- |
| Voces e historial | `references.db` (SQLite, con el audio dentro) |
| Python y mlx-audio | `python/`, `venv/` |

Los modelos se descargan en la caché de Hugging Face (`~/.cache/huggingface`).

Para llevar tus voces a otro Mac, usa **Exportar** e **Importar** en **Voces** (ver [Llevar las voces a otro Mac](./clone-voice#llevar-las-voces-a-otro-mac)).

## Desinstalar

Borra `Murmura.app` y la carpeta de datos de arriba. Si quieres recuperar espacio de los modelos, borra también los `mlx-community/Qwen3-TTS-*` de la caché de Hugging Face.
