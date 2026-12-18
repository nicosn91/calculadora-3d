# Calculadora 3D

Calculadora de costos para impresión 3D. Replica el Cotizador de una planilla de Google Sheets y se conecta a esa planilla: lee las impresoras, los materiales y las tarifas, y guarda cada cotización en la hoja Historial.

Se usa desde el navegador y se puede instalar como app en Mac y Windows (Chrome o Edge → "Instalar app").

## Qué hay en este repositorio

- `index.html`, `style.css`, `app.js`: la pantalla.
- `calc.js`: las fórmulas de cálculo (sin dependencias).
- `test.js`: prueba del cálculo contra el ejemplo de la planilla. Se corre con `node test.js`.
- `manifest.webmanifest`, `sw.js`, `icon*`: lo necesario para instalarla y abrirla sin conexión.

## Datos privados

Este repositorio es público, por eso **no contiene** costos, tarifas, cotizaciones ni claves. Todo eso vive en la planilla de Google. La dirección de la planilla y la clave se cargan en la pestaña "Conexión" de la app y quedan guardadas solo en la computadora de quien la usa.

## Cómo conectarla

1. En la planilla, abrí Extensiones → Apps Script y pegá el código de `apps-script/api.gs`.
2. Cambiá `API_TOKEN` por una clave larga y propia.
3. Implementar → Nueva implementación → Aplicación web.
4. Copiá la dirección que termina en `/exec` y pegala en la app, junto con la clave.

La planilla tiene que tener las hojas `Cotizador`, `Ajustes` y `Historial` con la estructura que usa el código.
