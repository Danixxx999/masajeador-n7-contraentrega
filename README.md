# Masajeador N7 — landing contraentrega

Página de un solo producto para vender el Masajeador N7 en Colombia, con **pago contraentrega**: el cliente no paga nada al pedir, paga en efectivo cuando el mensajero le entrega.

El cliente escoge 1, 2 o 3 unidades, llena la etiqueta de envío (nombre, celular, ciudad, dirección) y el pedido queda guardado en Supabase al instante. No necesita escribir por WhatsApp.

## Qué hay en cada carpeta

| Carpeta / archivo | Qué es |
|---|---|
| `codigo-fuente/` | El proyecto. Preact + Vite, en TypeScript. Aquí se trabaja. |
| `subir/` | Lo ya compilado. **Esto es lo que va al hosting**, tal cual. |
| `supabase.sql` | Deja listos los pedidos y los precios. Lo comparte con el morral: es el mismo archivo en los dos repositorios. |
| `LEEME.txt` | El manual completo, paso a paso y en español sencillo. |
| `pedidos.gs` | Opción vieja con Google Sheets. Sin usar. |

## Para trabajar en ella

```bash
cd codigo-fuente
npm install     # solo la primera vez
npm run dev     # ver los cambios en vivo
npm run build   # deja la carpeta "subir" lista otra vez
```

- Los textos están en `codigo-fuente/src/App.tsx`
- Los colores y animaciones en `codigo-fuente/src/styles.css`
- Las fotos y videos en `codigo-fuente/public/media/`

Si solo cambias los **precios**, no hace falta compilar: editas `subir/config.js` y lo vuelves a subir. **Cámbialos también en Supabase > Table Editor > `precios`**, que es el precio que queda en el pedido.

## Cómo llegan los pedidos

Van a una tabla de Supabase. La página no toca la tabla directo: llama a la función `crear_pedido`, que solo sabe crear pedidos, revisa los datos y pone el precio desde la tabla `precios`. Nadie puede leerlos, ni cambiarlos, ni borrarlos desde la página. Aunque alguien saque la llave del código de la página, no puede sacar la lista de clientes — para verla hay que entrar con la cuenta a supabase.com.

Por eso la llave que aparece en `config.js` es la **publicable** (`sb_publishable_`), que está hecha para ir en el navegador a la vista de todos. La llave secreta no se usa en ningún lado de esta página.

## Detalles

- **Sin dependencias pesadas**: la página compilada pesa ~37 kB de JavaScript.
- **Carga primero la foto**, y el video entra después solo si la conexión aguanta.
- La lista de municipios (DIVIPOLA, DANE) se baja aparte, ya con la página abierta. Si falla, el cliente igual puede pedir.
- Las animaciones de la primera pantalla corren continuas, y **se apagan solas** si el visitante tiene activado *reducir movimiento* en su dispositivo.

## Créditos

Lista de municipios: DIVIPOLA, DANE (CC BY-SA 4.0).
