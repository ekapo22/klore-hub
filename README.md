# Hub de mods de XV2 Suite · KLORE 2.0

Este repositorio es el catálogo que lee **XV2 Suite** en sus apartados **Comunidad** y **KLORE 2.0**.

## Cómo funciona
- **Comunidad**: cualquiera sube su mod desde XV2 Suite (o con el formulario "Subir mod a la Comunidad").
  Queda *pendiente*. Para publicarlo, ponle la etiqueta **aprobado** al issue. Para quitarlo, la etiqueta **retirar**.
- **KLORE 2.0**: solo lo que publica el dueño del repositorio (formulario "Publicar en KLORE 2.0"). Se publica solo.
- El robot (`.github/workflows/publicar.yml`) actualiza `community/index.json` y `klore/index.json`.

## Puesta en marcha (una vez)
1. Crea un repositorio **público** en GitHub y sube todo este contenido (también la carpeta `.github`).
2. En el repositorio: **Settings → Actions → General → Workflow permissions → Read and write permissions** → Save.
3. Crea las etiquetas: `mod-comunidad`, `pendiente`, `aprobado`, `retirar`, `publicado`, `retirado`, `klore`
   (**Issues → Labels → New label**). Si falta alguna, GitHub la crea al usarla, pero `aprobado` y `retirar` tienes que tenerlas.
4. En XV2 Suite → Ajustes → *Repositorio del hub* pon `tu-usuario/nombre-del-repo`.
