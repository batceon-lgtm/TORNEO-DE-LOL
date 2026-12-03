# Torneo LoL 1v1

Página estática para administrar un torneo personalizado de League of Legends. Se ejecuta con Live Server o GitHub Pages; el almacenamiento compartido de clips es opcional y usa el plan gratuito de Supabase.

## Cómo abrirla

Abre `index.html` con Live Server. La vista local de desarrollo usada durante esta fase es `http://127.0.0.1:8000/index.html`.

## Arquitectura

- `index.html` contiene las secciones Jugadores, Bracket, Clasificación, Ruleta y Randomizer.
- `css/style.css` conserva el tema gaming existente y añade los componentes de torneo y sus breakpoints responsive.
- `js/players.js` mantiene jugadores, perfiles, banners y `torneoLOL_players`.
- `js/tournament.js` es la fuente común del estado del torneo (`torneoLOL_tournament_v1`), normaliza datos antiguos y coordina eventos.
- `js/bracket.js` gestiona dos módulos 1VS1 con cruces editables y un módulo 3 de 2VS2 ARAM. El módulo 3 admite 10 jugadores repartidos en cinco parejas, una liga de cinco rondas, clasificación automática, semifinales (1.º vs 4.º y 2.º vs 3.º) y gran final.
- El cuadro principal de los módulos 1 y 2 usa una composición de doble llave: cuartos, semifinales, final del bracket principal, final de revancha contra el ganador del Infierno y tarjetas de posiciones 1.º–4.º. Los perdedores de cuartos alimentan el bracket del Infierno; el ganador de la revancha es campeón, el otro queda segundo, el perdedor de la final principal queda tercero y el perdedor del Infierno queda cuarto. En pantallas pequeñas, el cuadro permite desplazamiento horizontal.
- `js/standings.js` deriva PJ, PG, PP y puntos de los resultados vigentes; no acumula contadores, por lo que corregir un ganador no duplica estadísticas.
- `js/roulette.js` dibuja nombres desde los jugadores y guarda solamente el historial del sorteo. Al completar la selección de todos los participantes muestra sus banners en orden, reproduce `assets/sounds/EEG.mp3` y permite cerrar la pantalla con CONTINUAR. No modifica el bracket automáticamente.
- `data/champions.js` contiene el catálogo local de 173 campeones de Data Dragon 16.19.1 (`es_MX`). Los 173 iconos están en `assets/icons`, los splash arts base en `assets/splash-arts` y sus rutas reutilizables en `data/champion-splash-arts.js`.
- `js/randomizer.js` admite sorteo individual por jugador y modo 1VS1, mostrando los iconos locales de Riot durante la animación y el resultado. En individual, cada giro se guarda en el apartado del participante activo hasta un máximo de tres campeones, sin repetir dentro de su lista; cada posición comparte su categoría entre todos los jugadores para equilibrar las opciones. El botón de reinicio borra listas y categorías del randomizer; en 1VS1 selecciona una categoría compartida.
- `js/trophies.js` guarda estadísticas editables de minions, kills y torretas y muestra rankings separados. Los clips se guardan localmente mientras no se configure Supabase; con Supabase quedan públicos para reproducirse en otros dispositivos y solo la cuenta organizadora autenticada puede subirlos o borrarlos.

## Activar clips compartidos gratis

1. Crea un proyecto gratuito en [Supabase](https://supabase.com/dashboard). El plan gratis incluye 1 GB de archivos y un tamaño máximo por archivo de 50 MB; el proyecto puede pausarse si permanece inactivo.
2. En Authentication, desactiva los registros públicos y crea una cuenta solo para quien administrará los clips. No compartas la contraseña con los visitantes.
3. En SQL Editor, ejecuta `supabase/clips-storage.sql`. El bucket `torneo-clips` permitirá que cualquiera reproduzca los videos y limitará las cargas y eliminaciones a usuarios autenticados.
4. En Project Settings → API, copia Project URL y la clave pública `publishable` (o `anon` heredada) en `data/supabase-config.js`, en `url` y `anonKey`. Nunca uses una clave `service_role` en la página.
5. Publica esos cambios. Las personas podrán ver los clips al abrir la página; para subirlos, inicia sesión con la cuenta organizadora. Los clips que ya estén en IndexedDB en ese navegador se copiarán al almacenamiento compartido la primera vez que inicies sesión.

La clave pública aparece en el código del sitio, como es normal en una aplicación web; las políticas del bucket son las que limitan las operaciones de escritura. Mientras falte la configuración, la página conserva el funcionamiento local de clips en ese navegador.

## Reglas provisionales

La configuración actual está centralizada en `TOURNAMENT_CONFIG`: victoria = 3 puntos y derrota = 0 puntos. La liga 2VS2 muestra esos puntos en su propia clasificación y usa el enfrentamiento directo como desempate. La clasificación general ordena por puntos, victorias y conserva el orden de registro como desempate estable hasta definir una regla adicional.

Los módulos no aplican eliminación ni pases automáticos: cada cruce se prepara y se edita manualmente. Un cruce con un solo participante no suma estadísticas. Reiniciar los brackets pide confirmación y borra resultados, cruces y progreso, conservando jugadores, perfiles, banners, ruleta y randomizer.

## Compatibilidad

Los identificadores se añaden de forma compatible a jugadores guardados previamente. Los nombres de archivos de banners respetan su capitalización real para funcionar en GitHub Pages. El catálogo de campeones se actualiza manualmente cuando cambie la versión de Data Dragon; la fecha y fuente están indicadas al inicio de `data/champions.js`.
