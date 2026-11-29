(function () {
  var $ = function (id) { return document.getElementById(id); };
  var cfg = null;
  var ultimo = null; // último resultado calculado

  // ---------- almacenamiento local (solo en esta computadora) ----------
  function leer(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // ---------- formato ----------
  var pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
  function $$(n) { return n === null || n === undefined || isNaN(n) ? '-' : pesos.format(n); }
  function pct(n) { return n === null || n === undefined || isNaN(n) ? '-' : (n * 100).toFixed(1).replace('.', ',') + ' %'; }

  // ---------- conexión con la planilla ----------
  function api(accion, extra) {
    var url = leer('apiUrl'), token = leer('apiToken');
    if (!url || !token) return Promise.reject(new Error('Falta configurar la conexión'));
    var q = '?action=' + encodeURIComponent(accion) + '&token=' + encodeURIComponent(token) + (extra || '');
    return fetch(url + q).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.error === 'token' ? 'La clave no coincide' : (d.error || 'Error'));
      return d;
    });
  }

  function guardarEnPlanilla(fila) {
    var url = leer('apiUrl'), token = leer('apiToken');
    if (!url || !token) return Promise.reject(new Error('Falta configurar la conexión'));
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita la verificación previa de CORS
      body: JSON.stringify({ token: token, action: 'guardar', fila: fila })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.error === 'token' ? 'La clave no coincide' : (d.error || 'Error'));
      return d;
    });
  }

  // ---------- configuración (tablas de la planilla) ----------
  function setEstado(t, ok) {
    $('estado').textContent = t;
    $('estado').style.color = ok === false ? '#ffb4ab' : '#fff';
  }

  function cargarConfig() {
    setEstado('Conectando…');
    return api('config').then(function (d) {
      cfg = d.config;
      guardar('cfgCache', JSON.stringify(cfg));
      setEstado('Conectado a la planilla');
      armarCampos();
    }).catch(function (e) {
      var cache = leer('cfgCache');
      if (cache) {
        cfg = JSON.parse(cache);
        setEstado('Sin conexión (' + e.message + '): usando los últimos datos', false);
        armarCampos();
      } else {
        setEstado(e.message, false);
        mostrarTab('conexion');
      }
    });
  }

  function opciones(sel, lista, actual) {
    sel.innerHTML = '';
    lista.forEach(function (n) {
      var o = document.createElement('option');
      o.value = o.textContent = n;
      sel.appendChild(o);
    });
    if (actual && lista.indexOf(actual) > -1) sel.value = actual;
  }

  function armarCampos() {
    opciones($('impresora'), cfg.impresoras.map(function (p) { return p.nombre; }), $('impresora').value);
    opciones($('filamento'), cfg.materiales.map(function (m) { return m.nombre; }), $('filamento').value);
    $('lblPorcentaje').textContent = cfg.ajustes.metodo === 'Margen sobre venta' ? 'Margen sobre venta (%)' : 'Recargo sobre costo (%)';
    if (!$('porcentaje').dataset.tocado) $('porcentaje').value = cfg.ajustes.ganancia * 100;
    if (!$('colores').children.length) {
      for (var i = 0; i < 4; i++) {
        var tr = document.createElement('tr');
        tr.innerHTML = '<td><input class="nombreColor" placeholder="Color ' + (i + 1) + '"></td>' +
          '<td><input class="pieza" type="number" min="0" step="any"></td>' +
          '<td><input class="purga" type="number" min="0" step="any"></td>' +
          '<td><input class="precioKg" type="number" min="0" step="any" value="25000"></td>';
        $('colores').appendChild(tr);
      }
    }
    recalcular();
  }

  // ---------- cálculo ----------
  function n(id) { return $(id).value === '' ? 0 : Number($(id).value); }

  function leerEntrada() {
    var colores = Array.prototype.map.call(document.querySelectorAll('#colores tr'), function (tr) {
      return {
        pieza: tr.querySelector('.pieza').value, purga: tr.querySelector('.purga').value,
        precioKg: tr.querySelector('.precioKg').value
      };
    });
    return {
      unidades: n('unidades'), horas: n('horas'), minutos: n('minutos'),
      manualMin: n('manualMin'), disenoMin: n('disenoMin'),
      embalaje: n('embalaje'), accesorios: n('accesorios'), otros: n('otros'),
      reserva: n('reserva') / 100, impresora: $('impresora').value, filamento: $('filamento').value,
      comision: n('comision') / 100, otrosCargos: n('otrosCargos') / 100,
      porcentaje: n('porcentaje') / 100, redondeo: n('redondeo'),
      precioManual: $('precioManual').value, colores: colores
    };
  }

  function fila(t, v, clase) { return '<tr class="' + (clase || '') + '"><td>' + t + '</td><td>' + v + '</td></tr>'; }

  function recalcular() {
    if (!cfg) return;
    var inp = leerEntrada();
    var r = Calc.calcular(cfg, inp);
    ultimo = { inp: inp, r: r };
    $('r-precio').textContent = r.error ? 'Revisar %' : $$(r.precioUnidad);
    $('r-venta').textContent = r.error ? 'Revisar %' : $$(r.ventaTotal);
    $('r-ganancia').textContent = r.error ? 'Revisar %' : $$(r.ganancia);
    $('r-margen').textContent = r.error ? 'Revisar %' : pct(r.margen);
    var aviso = $('aviso');
    aviso.hidden = !r.error;
    if (r.error) aviso.textContent = 'Los porcentajes (comisión, cargos y ganancia) suman 100 % o más: no se puede calcular el precio.';
    $('detalle').innerHTML =
      fila('Material (' + r.gramos.toFixed(1).replace('.', ',') + ' g)', $$(r.materialPesos)) +
      fila('Electricidad (' + r.kwh.toFixed(2).replace('.', ',') + ' kWh)', $$(r.electricidad)) +
      fila('Amortización', $$(r.amortizacion)) +
      fila('Mantenimiento', $$(r.mantenimiento)) +
      fila('Reserva por fallas', $$(r.reserva)) +
      fila('Trabajo manual y diseño', $$(r.manual + r.diseno)) +
      fila('Embalaje, accesorios y otros', $$(r.embalaje + r.accesorios + r.otros)) +
      fila('Gastos fijos y cargo fijo', $$(r.gastosFijos + r.cargoFijo)) +
      fila('Costo completo del lote', $$(r.costoLote), 'total') +
      fila('Costo por unidad', $$(r.costoUnidad)) +
      fila('Precio mínimo por unidad', $$(r.precioMinimo));
  }

  // ---------- guardar en historial ----------
  function guardarCotizacion() {
    if (!ultimo || ultimo.r.error || ultimo.r.ventaTotal === null) {
      msg('msgGuardar', 'Corregí los datos antes de guardar.', 'error');
      return;
    }
    var i = ultimo.inp, r = ultimo.r;
    var colores = i.colores.filter(function (c) { return Number(c.pieza) || Number(c.purga); });
    $('guardar').disabled = true;
    guardarEnPlanilla({
      fecha: new Date().toISOString(),
      cliente: $('cliente').value.trim(), producto: $('producto').value.trim(),
      unidades: i.unidades, impresora: i.impresora, filamento: i.filamento,
      gramos: Math.round(r.gramos * 100) / 100, horas: Math.round(r.horas * 100) / 100,
      kwh: cfg.ajustes.electricidad, consumo: r.consumoW,
      costo: Math.round(r.costoLote * 100) / 100, venta: Math.round(r.ventaTotal * 100) / 100,
      porcentaje: i.porcentaje, notas: $('notas').value.trim()
    }).then(function (d) {
      msg('msgGuardar', 'Guardada en el Historial (fila ' + d.fila + ').', 'ok');
    }).catch(function (e) {
      msg('msgGuardar', 'No se pudo guardar: ' + e.message, 'error');
    }).then(function () { $('guardar').disabled = false; });
  }

  function msg(id, t, clase) { var el = $(id); el.textContent = t; el.className = 'msg ' + (clase || ''); }

  // ---------- historial ----------
  function fechaCorta(v) {
    var d = new Date(v);
    return isNaN(d) ? (v || '') : d.toLocaleDateString('es-AR');
  }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function cargarHistorial() {
    msg('msgHistorial', 'Cargando…');
    api('historial', '&limit=100').then(function (d) {
      $('filasHistorial').innerHTML = d.filas.map(function (f) {
        return '<tr><td>' + fechaCorta(f.fecha) + '</td><td>' + esc(f.cliente) + '</td><td>' + esc(f.producto) + '</td><td>' + esc(f.unidades) +
          '</td><td>' + esc(f.impresora) + '</td><td>' + esc(f.filamento) + '</td><td>' + $$(Number(f.costo)) + '</td><td>' + $$(Number(f.venta)) +
          '</td><td>' + (f.ganancia === '' ? '-' : $$(Number(f.ganancia))) + '</td><td>' + esc(f.notas) + '</td></tr>';
      }).join('');
      msg('msgHistorial', d.filas.length ? '' : 'Todavía no hay cotizaciones guardadas.');
    }).catch(function (e) { msg('msgHistorial', e.message, 'error'); });
  }

  // ---------- pestañas ----------
  function mostrarTab(t) {
    ['cotizar', 'historial', 'conexion'].forEach(function (x) { $('tab-' + x).hidden = x !== t; });
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
      b.classList.toggle('activa', b.dataset.tab === t);
    });
    if (t === 'historial') cargarHistorial();
  }

  // ---------- arranque ----------
  document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
      b.addEventListener('click', function () { mostrarTab(b.dataset.tab); });
    });
    document.querySelectorAll('#tab-cotizar input, #tab-cotizar select').forEach(function (el) {
      el.addEventListener('input', function () {
        if (el.id === 'porcentaje') el.dataset.tocado = '1';
        recalcular();
      });
    });
    $('guardar').addEventListener('click', guardarCotizacion);
    $('recargar').addEventListener('click', cargarHistorial);
    $('apiUrl').value = leer('apiUrl');
    $('apiToken').value = leer('apiToken');
    $('probar').addEventListener('click', function () {
      guardar('apiUrl', $('apiUrl').value.trim());
      guardar('apiToken', $('apiToken').value.trim());
      msg('msgConexion', 'Probando…');
      api('ping').then(function () {
        msg('msgConexion', 'Conexión correcta.', 'ok');
        return cargarConfig().then(function () { mostrarTab('cotizar'); });
      }).catch(function (e) { msg('msgConexion', 'No funcionó: ' + e.message, 'error'); });
    });
    cargarConfig();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
