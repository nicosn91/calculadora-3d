// Prueba: el ejemplo de la planilla v2 (X2D, PLA) debe dar el mismo resultado.
// Uso: node test.js
var Calc = require('./calc.js');
var cfg = {
  ajustes: { electricidad: 380, trabajoManual: 8000, diseno: 2000, gastosFijosMes: 0, horasMes: 150, cargoFijo: 0, metodo: 'Recargo sobre costo', ganancia: 2 },
  impresoras: [
    { nombre: 'A1 Combo', consumo: 100, valor: 0, residual: 0, vida: 5000, mantenimiento: 30 },
    { nombre: 'X2D', consumo: 250, valor: 0, residual: 0, vida: 5000, mantenimiento: 30 }
  ],
  materiales: [
    { nombre: 'PLA', recargo: 0, desgaste: 0 },
    { nombre: 'ABS', recargo: 0.3, desgaste: 0.25 }
  ]
};
var inp = {
  unidades: 8, horas: 4, minutos: 33, manualMin: 0, disenoMin: 0, embalaje: 0, accesorios: 0, otros: 0,
  reserva: 0.1, impresora: 'X2D', filamento: 'PLA', comision: 0, otrosCargos: 0, redondeo: 100, porcentaje: 2,
  precioManual: '',
  colores: [{ pieza: 113.8, purga: 0, precioKg: 25000 }]
};
var r = Calc.calcular(cfg, inp);
function ok(nombre, real, esperado) {
  var bien = Math.abs(real - esperado) < 0.005;
  console.log((bien ? 'OK  ' : 'FALLA ') + nombre + ': ' + real + ' (esperado ' + esperado + ')');
  if (!bien) process.exitCode = 1;
}
ok('costo del lote', r.costoLote, 3755.125);
ok('electricidad', r.electricidad, 432.25);
ok('mantenimiento', r.mantenimiento, 136.5);
ok('venta objetivo', r.ventaObjetivo, 11265.375);
ok('precio sugerido por unidad', r.sugerido, 1500);
ok('venta total', r.ventaTotal, 12000);
ok('ganancia', r.ganancia, 8244.875);
ok('margen', r.margen, 0.6870729166666667);
ok('costo por unidad', r.costoUnidad, 469.390625);

// Misma cotización con A1 Combo: la planilla daba 3.469,84
ok('costo del lote con A1 Combo', Calc.calcular(cfg, Object.assign({}, inp, { impresora: 'A1 Combo' })).costoLote, 3469.84375);
