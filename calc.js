// Lógica de cálculo: replica las fórmulas del Cotizador de la planilla.
// Sin dependencias, funciona en el navegador y en Node (para pruebas).
(function (root) {
  function num(x) {
    var n = Number(x);
    return isFinite(n) ? n : 0;
  }

  // cfg: { ajustes, impresoras, materiales }  (viene de la planilla)
  // inp: datos del lote cargados en la app
  function calcular(cfg, inp) {
    var aj = cfg.ajustes;
    var imp = cfg.impresoras.filter(function (p) { return p.nombre === inp.impresora; })[0] || cfg.impresoras[0];
    var mat = cfg.materiales.filter(function (m) { return m.nombre === inp.filamento; })[0] || { recargo: 0, desgaste: 0 };

    var unidades = num(inp.unidades);
    var horas = num(inp.horas) + num(inp.minutos) / 60;

    var gramos = 0, materialPesos = 0;
    (inp.colores || []).forEach(function (c) {
      var g = num(c.pieza) + num(c.purga);
      gramos += g;
      materialPesos += g / 1000 * num(c.precioKg);
    });

    var kwh = horas * num(imp.consumo) / 1000 * (1 + num(mat.recargo));
    var electricidad = kwh * num(aj.electricidad);
    var amortizacion = num(imp.vida) > 0 ? horas * (num(imp.valor) - num(imp.residual)) / num(imp.vida) : 0;
    var mantenimiento = horas * num(imp.mantenimiento) * (1 + num(mat.desgaste));
    var subtotal = materialPesos + electricidad + amortizacion + mantenimiento;
    var reserva = subtotal * num(inp.reserva);
    var manual = num(inp.manualMin) / 60 * num(aj.trabajoManual);
    var diseno = num(inp.disenoMin) / 60 * num(aj.diseno);
    var embalaje = unidades * num(inp.embalaje);
    var accesorios = unidades * num(inp.accesorios);
    var otros = num(inp.otros);
    var pctGastos = aj.gastosPct === undefined || aj.gastosPct === '' ? 1 : num(aj.gastosPct); // parte de los gastos que se asigna a 3D
    var gastosFijosHora = num(aj.horasMes) > 0 ? num(aj.gastosFijosMes) * pctGastos / num(aj.horasMes) : 0;
    var gastosFijos = horas * gastosFijosHora;
    var cargoFijo = num(aj.cargoFijo);
    var costoLote = subtotal + reserva + manual + diseno + embalaje + accesorios + otros + gastosFijos + cargoFijo;

    var com = num(inp.comision), cargos = num(inp.otrosCargos), pct = num(inp.porcentaje);
    var error = null;
    var ventaObjetivo = null;
    if (aj.metodo === 'Margen sobre venta') {
      if (com + cargos + pct >= 1) error = 'Revisar %';
      else ventaObjetivo = costoLote / (1 - com - cargos - pct);
    } else {
      if (com + cargos >= 1) error = 'Revisar %';
      else ventaObjetivo = costoLote * (1 + pct) / (1 - com - cargos);
    }

    var redondeo = num(inp.redondeo);
    var sugerido = null;
    if (ventaObjetivo !== null && unidades > 0) {
      sugerido = redondeo > 0
        ? Math.ceil(ventaObjetivo / unidades / redondeo - 1e-9) * redondeo
        : ventaObjetivo / unidades;
    }
    var manualVacio = inp.precioManual === '' || inp.precioManual === null || inp.precioManual === undefined;
    var precioUnidad = manualVacio ? sugerido : num(inp.precioManual);
    var ventaTotal = precioUnidad === null ? null : precioUnidad * unidades;
    var comisiones = ventaTotal === null ? null : ventaTotal * (com + cargos);
    var ganancia = ventaTotal === null ? null : ventaTotal - comisiones - costoLote;
    var margen = ventaTotal === null ? null : (ventaTotal === 0 ? 0 : ganancia / ventaTotal);
    var precioMinimo = (com + cargos >= 1 || unidades <= 0) ? null : costoLote / (1 - com - cargos) / unidades;

    return {
      error: error,
      horas: horas, gramos: gramos, materialPesos: materialPesos, kwh: kwh,
      electricidad: electricidad, amortizacion: amortizacion, mantenimiento: mantenimiento,
      subtotal: subtotal, reserva: reserva, manual: manual, diseno: diseno,
      embalaje: embalaje, accesorios: accesorios, otros: otros,
      gastosFijos: gastosFijos, cargoFijo: cargoFijo,
      costoLote: costoLote, costoUnidad: unidades > 0 ? costoLote / unidades : null,
      ventaObjetivo: ventaObjetivo, sugerido: sugerido, precioUnidad: precioUnidad,
      ventaTotal: ventaTotal, comisiones: comisiones, ganancia: ganancia, margen: margen,
      precioMinimo: precioMinimo,
      consumoW: num(imp.consumo)
    };
  }

  var api = { calcular: calcular };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
