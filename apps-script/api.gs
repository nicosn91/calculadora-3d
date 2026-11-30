// Entrada para la app. Se agrega al script de la planilla (Extensiones → Apps Script).
// IMPORTANTE: cambiá API_TOKEN por una clave larga y propia. No la subas a GitHub.
var API_TOKEN = 'CAMBIAR-POR-UNA-CLAVE-LARGA';
// PIN de administrador: protege el cambio de Ajustes. Cambialo por el tuyo.
var ADMIN_PIN = 'CAMBIAR-PIN';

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
    if (d.action === 'editarHistorial') { pinOk_(d.pin); return respuesta_({ ok: true, fila: editarFila_(d) }); }
    if (d.action === 'eliminarHistorial') { pinOk_(d.pin); return respuesta_({ ok: true, eliminada: eliminarFila_(d) }); }
    if (d.action === 'verificarPin') { pinOk_(d.pin); return respuesta_({ ok: true }); }
    if (d.action === 'guardarConfig') { pinOk_(d.pin); guardarConfig_(d.config); return respuesta_({ ok: true, config: leerConfig_() }); }
    return respuesta_({ ok: false, error: 'accion' });
  } catch (err) {
    return respuesta_({ ok: false, error: String(err) });
  }
}

function leerConfig_() {
  var aj = SpreadsheetApp.getActive().getSheetByName('Ajustes');
  var imp = aj.getRange('H2:N6').getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { nombre: r[0], consumo: r[1], valor: r[2], residual: r[3], vida: r[4], mantenimiento: r[5], cantidad: r[6] };
  });
  var mat = aj.getRange('H9:J13').getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { nombre: r[0], recargo: r[1], desgaste: r[2] };
  });
  return {
    ajustes: {
      electricidad: aj.getRange('C5').getValue(),
      trabajoManual: aj.getRange('C11').getValue(),
      diseno: aj.getRange('C12').getValue(),
      gastosFijosMes: aj.getRange('C13').getValue(),
      horasMes: aj.getRange('C14').getValue(),
      horasDia: aj.getRange('I26').getValue(),
      diasMes: aj.getRange('I27').getValue(),
      usoPct: aj.getRange('I28').getValue(),
      cargoFijo: aj.getRange('C15').getValue(),
      metodo: aj.getRange('C16').getValue(),
      ganancia: aj.getRange('C17').getValue(),
      gastosPct: (aj.getRange('I22').getValue() === '' ? 1 : aj.getRange('I22').getValue())
    },
    impresoras: imp,
    materiales: mat,
    gastos: aj.getRange('H16:I20').getValues().map(function (r) { return { nombre: r[0], monto: r[1] }; })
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
  return vals.map(function (r, j) {
    return {
      fila: 2 + desde + j,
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

// ---- Editar / eliminar filas del Historial (piden PIN) ----
function filaHistorial_(h, d) {
  var fila = Number(d.fila);
  var colA = h.getRange('A2:A').getValues();
  var n = 0;
  while (n < colA.length && colA[n][0] !== '') n++;
  if (!(fila >= 2 && fila <= n + 1)) throw new Error('La fila ya no existe. Recargá el historial.');
  var r = h.getRange(fila, 1, 1, 3).getValues()[0];
  var esp = d.esperado || {};
  if (String(r[1]) !== String(esp.cliente) || String(r[2]) !== String(esp.producto)) throw new Error('La fila cambió en la planilla. Recargá el historial.');
  return { fila: fila, ultima: n + 1 };
}

function editarFila_(d) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var h = SpreadsheetApp.getActive().getSheetByName('Historial');
    var f = filaHistorial_(h, d);
    var x = d.datos || {};
    var texto = function (v) {
      var t = String(v === undefined || v === null ? '' : v).slice(0, 300);
      return /^[=+\-@]/.test(t) ? "'" + t : t; // evita que el texto se tome como fórmula
    };
    var numero = function (v, nombre) { return (v === '' || v === null || v === undefined) ? '' : num_(v, nombre); };
    var vals = {
      unidades: numero(x.unidades, 'unidades'), gramos: numero(x.gramos, 'gramos'), horas: numero(x.horas, 'horas'),
      costo: numero(x.costo, 'costo'), venta: numero(x.venta, 'venta')
    };
    h.getRange(f.fila, 2, 1, 2).setValues([[texto(x.cliente), texto(x.producto)]]);
    h.getRange(f.fila, 4).setValue(vals.unidades);
    h.getRange(f.fila, 6).setValue(texto(x.filamento));
    h.getRange(f.fila, 7, 1, 2).setValues([[vals.gramos, vals.horas]]);
    h.getRange(f.fila, 11, 1, 2).setValues([[vals.costo, vals.venta]]);
    h.getRange(f.fila, 15).setValue(texto(x.notas));
    return f.fila;
  } finally { lock.releaseLock(); }
}

function eliminarFila_(d) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var h = SpreadsheetApp.getActive().getSheetByName('Historial');
    var f = filaHistorial_(h, d);
    // No se borra la fila entera para no llevarse la fórmula de la columna M (ganancia): se suben los datos.
    if (f.fila < f.ultima) {
      var cant = f.ultima - f.fila;
      var a = h.getRange(f.fila + 1, 1, cant, 12).getValues();
      var b = h.getRange(f.fila + 1, 14, cant, 2).getValues();
      h.getRange(f.fila, 1, cant, 12).setValues(a);
      h.getRange(f.fila, 14, cant, 2).setValues(b);
    }
    h.getRange(f.ultima, 1, 1, 12).clearContent();
    h.getRange(f.ultima, 14, 1, 2).clearContent();
    return true;
  } finally { lock.releaseLock(); }
}

function num_(v, nombre) {
  var n = Number(v);
  if (v === '' || v === null || isNaN(n) || n < 0) throw new Error('Valor inválido en ' + nombre);
  return n;
}

function guardarConfig_(cfg) {
  var aj = SpreadsheetApp.getActive().getSheetByName('Ajustes');
  var a = cfg.ajustes || {};
  var celdas = { electricidad: 'C5', trabajoManual: 'C11', diseno: 'C12', horasDia: 'I26', diasMes: 'I27', cargoFijo: 'C15', ganancia: 'C17' };
  var vals = {};
  Object.keys(celdas).forEach(function (k) { vals[k] = num_(a[k], k); });
  if (a.metodo !== 'Recargo sobre costo' && a.metodo !== 'Margen sobre venta') throw new Error('Método inválido');
  var imp = (cfg.impresoras || []).map(function (p) {
    return [num_(p.consumo, 'consumo'), num_(p.valor, 'valor'), num_(p.residual, 'residual'), num_(p.vida, 'vida'), num_(p.mantenimiento, 'mantenimiento')];
  });
  var cant = (cfg.impresoras || []).map(function (p) { return [num_(p.cantidad, 'cantidad de impresoras')]; });
  var uso = num_(a.usoPct, 'porcentaje de uso');
  if (uso > 1) throw new Error('El porcentaje de uso no puede pasar de 100%');
  if (vals.horasDia > 24) throw new Error('Las horas por día no pueden pasar de 24');
  var mat = (cfg.materiales || []).map(function (m) { return [num_(m.recargo, 'recargo'), num_(m.desgaste, 'desgaste')]; });
  var nImp = aj.getRange('H2:H6').getValues().filter(function (r) { return r[0] !== ''; }).length;
  var nMat = aj.getRange('H9:H13').getValues().filter(function (r) { return r[0] !== ''; }).length;
  if (imp.length !== nImp || mat.length !== nMat) throw new Error('La cantidad de impresoras o materiales no coincide con la planilla');
  var gas = (cfg.gastos || []).map(function (g) { return [num_(g.monto, 'gasto')]; });
  if (gas.length && gas.length !== 5) throw new Error('Los gastos fijos no coinciden con la planilla');
  if (gas.length) aj.getRange(16, 9, 5, 1).setValues(gas); // C13 es una suma de estas celdas
  if (a.gastosPct !== undefined) {
    var pct = num_(a.gastosPct, 'porcentaje de gastos');
    if (pct > 1) throw new Error('El porcentaje de gastos no puede pasar de 100%');
    aj.getRange('I22').setValue(pct);
  }
  if (vals.diasMes > 31) throw new Error('Los días por mes no pueden pasar de 31');
  Object.keys(celdas).forEach(function (k) { aj.getRange(celdas[k]).setValue(vals[k]); });
  aj.getRange('I28').setValue(uso);
  if (cant.length) aj.getRange(2, 14, cant.length, 1).setValues(cant); // C14 es una fórmula: cantidad × horas × días × uso
  aj.getRange('C16').setValue(a.metodo);
  if (imp.length) aj.getRange(2, 9, imp.length, 5).setValues(imp);
  if (mat.length) aj.getRange(9, 9, mat.length, 2).setValues(mat);
}

// Verifica el PIN. Después de 5 fallos seguidos bloquea 15 minutos.
function pinOk_(pin) {
  var cache = CacheService.getScriptCache();
  var fallos = Number(cache.get('pinFallos') || 0);
  if (fallos >= 5) throw new Error('Demasiados intentos. Probá de nuevo en 15 minutos.');
  if (String(pin) !== ADMIN_PIN) {
    cache.put('pinFallos', String(fallos + 1), 900);
    throw new Error('PIN incorrecto');
  }
  cache.remove('pinFallos');
}
