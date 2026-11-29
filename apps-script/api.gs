// Entrada para la app. Se agrega al script de la planilla (Extensiones → Apps Script).
// IMPORTANTE: cambiá API_TOKEN por una clave larga y propia. No la subas a GitHub.
var API_TOKEN = 'CAMBIAR-POR-UNA-CLAVE-LARGA';

function respuesta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var p = e.parameter || {};
    if (p.token !== API_TOKEN) return respuesta_({ ok: false, error: 'token' });
    if (p.action === 'ping') return respuesta_({ ok: true });
    if (p.action === 'config') return respuesta_({ ok: true, config: leerConfig_() });
    if (p.action === 'historial') return respuesta_({ ok: true, filas: leerHistorial_(Number(p.limit) || 50) });
    return respuesta_({ ok: false, error: 'accion' });
  } catch (err) {
    return respuesta_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.token !== API_TOKEN) return respuesta_({ ok: false, error: 'token' });
    if (d.action === 'guardar') return respuesta_({ ok: true, fila: guardarFila_(d.fila) });
    return respuesta_({ ok: false, error: 'accion' });
  } catch (err) {
    return respuesta_({ ok: false, error: String(err) });
  }
}

function leerConfig_() {
  var aj = SpreadsheetApp.getActive().getSheetByName('Ajustes');
  var imp = aj.getRange('H2:M3').getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { nombre: r[0], consumo: r[1], valor: r[2], residual: r[3], vida: r[4], mantenimiento: r[5] };
  });
  var mat = aj.getRange('H6:J10').getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { nombre: r[0], recargo: r[1], desgaste: r[2] };
  });
  return {
    ajustes: {
      electricidad: aj.getRange('C5').getValue(),
      trabajoManual: aj.getRange('C11').getValue(),
      diseno: aj.getRange('C12').getValue(),
      gastosFijosMes: aj.getRange('C13').getValue(),
      horasMes: aj.getRange('C14').getValue(),
      cargoFijo: aj.getRange('C15').getValue(),
      metodo: aj.getRange('C16').getValue(),
      ganancia: aj.getRange('C17').getValue()
    },
    impresoras: imp,
    materiales: mat
  };
}

function leerHistorial_(limite) {
  var h = SpreadsheetApp.getActive().getSheetByName('Historial');
  var colA = h.getRange('A2:A').getValues();
  var n = 0;
  while (n < colA.length && colA[n][0] !== '') n++;
  if (n === 0) return [];
  var desde = Math.max(0, n - limite);
  var vals = h.getRange(2 + desde, 1, n - desde, 15).getValues();
  return vals.map(function (r) {
    return {
      fecha: r[0] instanceof Date ? r[0].toISOString() : r[0],
      cliente: r[1], producto: r[2], unidades: r[3], impresora: r[4], filamento: r[5],
      gramos: r[6], horas: r[7], kwh: r[8], consumo: r[9], costo: r[10], venta: r[11],
      ganancia: r[12], porcentaje: r[13], notas: r[14]
    };
  }).reverse();
}

function guardarFila_(f) {
  var h = SpreadsheetApp.getActive().getSheetByName('Historial');
  var colA = h.getRange('A2:A').getValues();
  var n = 0;
  while (n < colA.length && colA[n][0] !== '') n++;
  var destino = n + 2;
  var fila = [
    f.fecha ? new Date(f.fecha) : new Date(), f.cliente || '', f.producto || '', f.unidades || '',
    f.impresora || '', f.filamento || '', f.gramos || '', f.horas || '', f.kwh || '', f.consumo || '',
    f.costo || '', f.venta || ''
  ];
  h.getRange(destino, 1, 1, 12).setValues([fila]);
  h.getRange(destino, 1).setNumberFormat('dd/mm/yyyy');
  h.getRange(destino, 14, 1, 2).setValues([[f.porcentaje === undefined ? '' : f.porcentaje, f.notas || '']]);
  return destino;
}
