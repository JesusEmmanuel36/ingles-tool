# English Lens

PWA para fotografiar preguntas de inglés y consultar respuestas con una justificación breve. Servidor Node.js sin dependencias; API de OpenAI Responses con imágenes y salida estructurada.

## Iniciar

Requiere Node.js 22 o posterior (recomendado 24).

1. Copia `.env.example` a `.env`.
2. Agrega `OPENAI_API_KEY` en `.env`. Nunca la pongas en `public/` ni en el navegador.
3. Ejecuta `npm start`.
4. Abre http://localhost:3000 en la computadora.

No requiere `npm install`. Para reiniciar automáticamente al cambiar código: `npm run dev`. Reinicia el servidor después de cambiar `.env`.

## Desplegar en Vercel

1. Sube este proyecto a un repositorio privado de GitHub. No subas `.env` (ya está ignorado). No pegues claves en el código.
2. En Vercel, selecciona **Add New > Project** e importa el repositorio.
3. Usa **Framework Preset: Other**, Node.js **24.x** y directorio raíz del proyecto. `vercel.json` configura `public` como salida, sin compilación. Las rutas `api/solve.js` y `api/status.js` se ejecutan como funciones Node.
4. En **Environment Variables**, agrega para el entorno Production (y Preview si lo vas a probar allí):

   ```env
   OPENAI_API_KEY=tu_clave
   OPENAI_MODEL=gpt-6.2-astra
   OPENAI_REASONING_EFFORT=high
   APP_PASSWORD=una_contraseña_larga
   MAX_OUTPUT_TOKENS=6000
   ```

5. Pulsa **Deploy**. Si cambias variables después, haz un **Redeploy** para aplicarlas. No necesitas configurar PORT, HOST ni VERCEL: Vercel proporciona esta última automáticamente.
6. Abre la URL HTTPS en Safari del iPhone. En el engrane introduce tu `APP_PASSWORD` y pulsa **Conectar**. Después usa **Compartir > Agregar a pantalla de inicio**.

También puedes desplegar desde la raíz con la CLI oficial de Vercel (`vercel` para una vista previa o `vercel --prod` para producción), configurando antes las variables en el proyecto. `.vercel/` está ignorado. No se ha publicado automáticamente desde este proyecto.

### Límites en Vercel

- Fluid compute está habilitado en la configuración. La función de resolución tiene un máximo de 300 segundos y la llamada a OpenAI se cancela tras 180 segundos, para poder devolver un mensaje antes del límite del alojamiento.
- Se aceptan hasta 6 fotos si el JSON completo cabe en **4 MB**. Se conserva un margen respecto al límite predeterminado de Vercel de 4.5 MB. La aplicación comprueba el tamaño antes de enviarlo; si lo supera, envía menos fotos o recórtalas. No se reduce automáticamente la legibilidad para forzar la subida.
- `APP_PASSWORD` es obligatorio en Vercel: sin configurarlo, la API no procesa consultas. La interfaz se puede abrir públicamente, pero la resolución requiere la contraseña.
- `MAX_REQUESTS` y el bloqueo de consultas simultáneas viven **por instancia**, no son un límite global ni persistente en Vercel. Las instancias se pueden reiniciar o multiplicar. Por eso no se muestra ese contador en la nube. Para un límite global haría falta almacenamiento compartido. Revisa el consumo en OpenAI; esto no impone un presupuesto monetario.
- El historial sigue guardándose en el navegador. El historial de la dirección local no se transfiere al dominio nuevo.

Referencias: [límites de funciones](https://vercel.com/docs/functions/limitations) y [runtime Node.js](https://vercel.com/docs/functions/runtimes/node-js).

## En el iPhone

Para probar, conecta el iPhone y la computadora a la misma red Wi-Fi. Con el servidor encendido, abre en Safari `http://IP_LOCAL_DE_TU_COMPUTADORA:3000`. Puedes tomar fotos con el selector de archivos. La red debe permitir conexiones entre dispositivos y el firewall debe permitir Node. En Mac puedes consultar tu IP en Configuración del Sistema > Wi-Fi > Detalles > TCP/IP.

Para la experiencia completa de PWA, instalación y caché sin conexión, sirve la app con **HTTPS** desde un alojamiento Node.js o un túnel HTTPS hacia el puerto 3000. En Safari usa Compartir > Agregar a pantalla de inicio. La computadora/servidor debe estar encendido y accesible para nuevas consultas. `localhost` en el iPhone se refiere al propio teléfono.

Antes de exponer el servidor a internet, configura `APP_PASSWORD` con una contraseña larga en `.env`; introdúcela en el engrane de la app. Usa HTTPS para que la contraseña viaje cifrada. Esta app está pensada para uso personal; no incluye gestión multiusuario.

## Uso

- Agrega hasta 6 fotos desde cámara o galería. Se convierten a JPG con un máximo de 2200 px en su lado mayor. Si una página completa queda poco legible, toma fotos más cercanas.
- Adjunta también la lectura que acompaña las preguntas. Cada consulta es independiente: el historial no se reenvía al modelo.
- Puedes escribir una pregunta sin foto o agregar contexto.
- Pulsa Resolver. La respuesta conserva la numeración y muestra información faltante cuando corresponda.
- El historial guarda hasta 100 consultas en el navegador, sin las fotos. Otros usuarios del dispositivo podrían verlo. Borrar datos del navegador elimina el historial.
- Sin internet, puedes abrir el historial si la app se cargó previamente con HTTPS. Resolver requiere internet.

## Configuración y consumo

`OPENAI_MODEL` permite cambiar de modelo si tu cuenta no tiene acceso al predeterminado `gpt-6.2-astra`. `OPENAI_REASONING_EFFORT=high` prioriza razonamiento. La disponibilidad y los valores admitidos dependen del modelo. Las respuestas pueden contener errores.

`MAX_OUTPUT_TOKENS=6000` limita los tokens de salida por consulta, incluidos los de razonamiento. Si se agota ese límite, la aplicación avisa que la respuesta quedó incompleta. Puedes aumentarlo o enviar menos preguntas por consulta. No es un límite de dólares.

`MAX_REQUESTS=100` limita las solicitudes enviadas a OpenAI por proceso del servidor. Incluye intentos fallidos y vuelve a cero al reiniciar. Solo se procesa una consulta a la vez. En local, el contador se comparte entre quienes usen ese proceso. En Vercel es solo por instancia, como se explica arriba. Consulta el consumo real en tu cuenta de OpenAI. Una respuesta breve puede consumir tokens de razonamiento adicionales; los errores y tiempos de espera pueden generar consumo. No se reintenta automáticamente.

Las imágenes se envían a OpenAI; no se guardan en disco en el servidor. La solicitud utiliza `store:false`; eso no constituye una garantía de retención cero por parte del proveedor. El service worker solo guarda los archivos de la interfaz y nunca las respuestas de `/api/`. La contraseña de la app dura la sesión de la pestaña; no es tu API key.

## Verificación

`npm test` prueba validación de imágenes, autenticación, protección de archivos, límite de solicitudes y el flujo de resolución con OpenAI simulado. Una consulta real requiere tu key y genera consumo.

## Guía de referencia

En Resolver, abre **Guía de referencia**. Pega el contenido o carga un archivo `.txt`/`.md` (hasta 60,000 caracteres). Se guarda solo en ese navegador, por separado del historial; puedes quitarla con **Quitar guía**. Los PDF, Word y fotos de una guía deben convertirse a texto antes de cargarlos en este apartado.

La guía completa se envía como referencia con cada consulta. El modelo recibe la instrucción de analizarla primero, usarla cuando respalde la respuesta y usar sus conocimientos cuando no encuentre respaldo suficiente. Cada pregunta indica su fuente. Las respuestas basadas en la guía incluyen un fragmento literal que el servidor verifica contra el texto enviado. La existencia literal de la cita no garantiza que su interpretación sea correcta: verifica también su relevancia. Si no se puede verificar la cita, se informa del error sin reintentar automáticamente.

El contenido de la guía aumenta los tokens de entrada y puede incrementar el costo y la latencia. La guía y las fotos deben caber juntas en el límite de 4 MB. No se incluye la guía completa en los registros del historial, pero sí las citas que acompañan las respuestas.

### Guía de Public Speaking incluida

La guía facilitada por el usuario está integrada en `data/default-guide.mjs`, fuera de los archivos públicos. Contiene los capítulos 1, 2, 4, 5, 6, 7 y 17. El servidor la usa automáticamente cuando no se envía una guía personalizada; funciona en local y en Vercel sin configuración adicional. Una guía escrita o cargada en la interfaz reemplaza la incluida para esa consulta. **Usar guía incluida** elimina esa personalización. El archivo forma parte del código del repositorio, aunque no se sirve por una ruta pública de la app.
