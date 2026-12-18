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
      if (!d.ok) throw new Error(d.error === 'token' ? 'La clave no coincide' : String(d.error || 'Error').replace(/^Error: /, ''));
      return d;
    });
  }

  function guardarEnPlanilla(fila) { return postApi('guardar', { fila: fila }); }

  function postApi(accion, extra) {
    var url = leer('apiUrl'), token = leer('apiToken');
    if (!url || !token) return Promise.reject(new Error('Falta configurar la conexión'));
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita la verificación previa de CORS
      body: JSON.stringify(Object.assign({ token: token, action: accion }, extra))
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.error === 'token' ? 'La clave no coincide' : String(d.error || 'Error').replace(/^Error: /, ''));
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

  // ---------- nueva cotización ----------
  function nuevaCotizacion() {
    ['cliente', 'producto', 'notas', 'precioManual'].forEach(function (id) { $(id).value = ''; });
    ['horas', 'minutos', 'manualMin', 'disenoMin', 'embalaje', 'accesorios', 'otros'].forEach(function (id) { $(id).value = 0; });
    $('unidades').value = 1;
    Array.prototype.forEach.call(document.querySelectorAll('#colores tr'), function (tr) {
      tr.querySelector('.nombreColor').value = '';
      tr.querySelector('.pieza').value = '';
      tr.querySelector('.purga').value = '';
    });
    msg('msgGuardar', '', '');
    recalcular();
    $('cliente').focus();
  }

  function msg(id, t, clase) { var el = $(id); el.textContent = t; el.className = 'msg ' + (clase || ''); }

  // ---------- historial ----------
  function fechaCorta(v) {
    var d = new Date(v);
    return isNaN(d) ? (v || '') : d.toLocaleDateString('es-AR');
  }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var filasCache = [], presFila = null;
  function cargarHistorial() {
    msg('msgHistorial', 'Cargando…');
    api('historial', '&limit=100').then(function (d) {
      $('filasHistorial').innerHTML = (filasCache = d.filas).map(function (f, i) {
        return '<tr><td>' + fechaCorta(f.fecha) + '</td><td>' + esc(f.cliente) + '</td><td>' + esc(f.producto) + '</td><td>' + esc(f.unidades) +
          '</td><td>' + esc(f.impresora) + '</td><td>' + esc(f.filamento) + '</td><td class="soloAdmin">' + $$(Number(f.costo)) + '</td><td>' + $$(Number(f.venta)) +
          '</td><td class="soloAdmin">' + (f.ganancia === '' ? '-' : $$(Number(f.ganancia))) + '</td><td>' + esc(f.notas) + '</td><td class="celdaAcciones"><button class="btnPdf" data-i="' + i + '">PDF</button> <button class="btnEd soloAdmin" data-i="' + i + '">Editar</button> <button class="btnDel soloAdmin" data-i="' + i + '">Eliminar</button></td></tr>';
      }).join('');
      msg('msgHistorial', d.filas.length ? '' : 'Todavía no hay cotizaciones guardadas.');
    }).catch(function (e) { msg('msgHistorial', e.message, 'error'); });
  }


  // ---------- negocio (nombre y logo del presupuesto) ----------
  function nombreNegocio() { return leer('nombreNegocio') || 'Lita Pack & 3D'; }
  function cargarNegocio() {
    $('nombreNegocio').value = nombreNegocio();
    $('logoVista').src = leer('logoNegocio') || 'logo.svg';
  }
  function salirModoEmpleado(pin) {
    postApi('verificarPin', { pin: pin }).then(function () {
      guardar('modoEmpleado', '0'); document.body.classList.remove('empleado');
      $('modoEmpleado').checked = false; $('modoPinBox').hidden = true; msg('msgModo', 'Modo empleado desactivado.', 'ok');
    }).catch(function (e) { $('modoEmpleado').checked = true; msg('msgModo', e.message, 'error'); });
  }
  function iniciarNegocio() {
    cargarNegocio();
    $('nombreNegocio').addEventListener('input', function () { guardar('nombreNegocio', $('nombreNegocio').value.trim()); });
    $('logoArchivo').addEventListener('change', function () {
      var f = $('logoArchivo').files[0]; if (!f) return;
      if (f.size > 1500000) { msg('msgNegocio', 'El logo pesa demasiado (máx. 1,5 MB).', 'error'); return; }
      var rd = new FileReader();
      rd.onload = function () { guardar('logoNegocio', rd.result); cargarNegocio(); msg('msgNegocio', 'Logo actualizado.', 'ok'); };
      rd.readAsDataURL(f);
    });
    $('logoQuitar').addEventListener('click', function () { guardar('logoNegocio', ''); cargarNegocio(); msg('msgNegocio', 'Se volvió al logo original.', 'ok'); });
  }

  // ---------- presupuesto en PDF ----------
  var histSel = null, histModo = '';
  function abrirHist(modo, f) {
    histSel = f; histModo = modo;
    $('hTitulo').textContent = modo === 'editar' ? 'Editar cotización' : 'Eliminar cotización';
    $('hCampos').hidden = modo !== 'editar';
    if (modo === 'editar') {
      $('hCliente').value = f.cliente; $('hProducto').value = f.producto; $('hUnidades').value = f.unidades;
      $('hFilamento').value = f.filamento; $('hGramos').value = f.gramos; $('hHoras').value = f.horas;
      $('hCosto').value = f.costo; $('hVenta').value = f.venta; $('hNotas').value = f.notas;
      $('hAviso').textContent = 'Los cambios se guardan en la hoja Historial. La ganancia se recalcula sola con el costo y la venta.';
    } else {
      $('hAviso').textContent = 'Se va a eliminar de la planilla la cotización de ' + (f.cliente || '(sin cliente)') + ' · ' + (f.producto || '(sin producto)') +
        ' (' + fechaCorta(f.fecha) + ', venta ' + $$(Number(f.venta)) + '). No se puede deshacer.';
    }
    $('hPinBox').hidden = !!pinAdmin; $('hPin').value = '';
    $('hOk').textContent = modo === 'editar' ? 'Guardar cambios' : 'Eliminar'; $('hOk').className = modo === 'editar' ? 'principal' : 'peligro';
    msg('msgHist', ''); $('dlgHist').hidden = false;
    if (!pinAdmin) $('hPin').focus();
  }
  function confirmarHist() {
    var pin = pinAdmin || $('hPin').value.trim();
    if (!pin) { msg('msgHist', 'Ingresá el PIN de administrador.', 'error'); return; }
    var base = { fila: histSel.fila, esperado: { cliente: histSel.cliente, producto: histSel.producto }, pin: pin };
    var p;
    if (histModo === 'editar') {
      var v = function (id) { return $(id).value; };
      base.datos = { cliente: v('hCliente'), producto: v('hProducto'), unidades: v('hUnidades'), filamento: v('hFilamento'),
        gramos: v('hGramos'), horas: v('hHoras'), costo: v('hCosto'), venta: v('hVenta'), notas: v('hNotas') };
      p = postApi('editarHistorial', base);
    } else p = postApi('eliminarHistorial', base);
    $('hOk').disabled = true; msg('msgHist', 'Guardando…');
    p.then(function () { pinAdmin = pin; $('dlgHist').hidden = true; cargarHistorial(); })
      .catch(function (e) { msg('msgHist', e.message, 'error'); if (/PIN|intentos/.test(e.message)) { pinAdmin = ''; $('hPinBox').hidden = false; } })
      .then(function () { $('hOk').disabled = false; });
  }

  function abrirPresupuesto(f) {
    presFila = f;
    $('presResumen').textContent = (f.cliente || 'Sin cliente') + ' · ' + (f.producto || 'Sin producto') + ' · ' + f.unidades + ' u. · ' + $$(Number(f.venta));
    $('pDetalle').value = f.notas || '';
    var v = new Date(); v.setDate(v.getDate() + 7);
    if (!$('pValidez').value) $('pValidez').value = v.toISOString().slice(0, 10);
    $('dlgPres').hidden = false;
  }
  function medidasTexto() {
    var p = [['Ancho', 'pAncho'], ['Profundidad', 'pProf'], ['Alto', 'pAlto']].filter(function (x) { return $(x[1]).value !== ''; });
    if (!p.length) return '';
    return p.map(function (x) { return x[0] + ' ' + $(x[1]).value; }).join(' × ') + ' ' + $('pUnidad').value;
  }
  function generarPresupuesto() {
    var f = presFila, u = Number(f.unidades) || 1, venta = Number(f.venta) || 0;
    var envio = Number($('pEnvio').value) || 0, desc = Number($('pDescuento').value) || 0, sena = Number($('pSena').value) || 0;
    var total = venta + envio - desc, importeSena = total * sena / 100;
    var val = $('pValidez').value ? new Date($('pValidez').value + 'T12:00:00').toLocaleDateString('es-AR') : '';
    function fl(t, v) { return '<tr><td class="et">' + t + '</td><td>' + esc(v) + '</td></tr>'; }
    $('docPres').innerHTML =
      '<div class="cab"><img class="logoPres" src="' + (leer('logoNegocio') || 'logo.svg') + '" alt="' + esc(nombreNegocio()) + '"><div class="tit">PRESUPUESTO</div></div><div class="linea"></div>' +
      '<table class="datos">' + fl('Presupuesto N.°', $('pNumero').value) + fl('Fecha', new Date().toLocaleDateString('es-AR')) +
      fl('Cliente', f.cliente) + fl('Contacto', $('pContacto').value) + fl('Producto', f.producto) +
      fl('Material', f.filamento) + fl('Color', $('pColor').value) + fl('Medidas', medidasTexto()) + '</table>' +
      '<h3>Detalle y personalización</h3><p class="detallePres">' + esc($('pDetalle').value).replace(/\n/g, '<br>') + '</p>' +
      '<table class="items"><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead><tbody>' +
      '<tr><td>' + esc(f.producto) + '</td><td>' + u + '</td><td>' + $$(venta / u) + '</td><td>' + $$(venta) + '</td></tr>' +
      '<tr><td colspan="3">Envío / entrega</td><td>' + $$(envio) + '</td></tr>' +
      '<tr><td colspan="3">Descuento</td><td>- ' + $$(desc) + '</td></tr></tbody></table>' +
      '<h3 class="total">TOTAL EN PESOS: ' + $$(total) + '</h3>' +
      (sena > 0 ? '<table class="datos">' + fl('Seña acordada', sena + ' %') + fl('Importe de la seña', $$(importeSena)) + fl('Saldo a abonar', $$(total - importeSena)) + '</table>' : '') +
      '<h3>Condiciones del presupuesto</h3><table class="datos">' + fl('Plazo de entrega', $('pPlazo').value) + fl('Validez hasta', val) +
      fl('Forma de pago', $('pPago').value) + fl('Retiro / envío', $('pRetiro').value) + fl('Contacto ' + nombreNegocio(), $('pContactoCubica').value) + '</table>';
    $('dlgPres').hidden = true;
    var doc = $('docPres');
    document.body.appendChild(doc);      // directo bajo <body>, para que el CSS de impresión lo muestre
    doc.hidden = false;
    document.title = 'Presupuesto ' + ($('pNumero').value || '') + ' ' + (f.cliente || '');
    document.body.classList.add('imprimiendoPres');
    var limpiar = function () {
      document.body.classList.remove('imprimiendoPres');
      document.title = 'Calculadora 3D';
      window.removeEventListener('afterprint', limpiar);
    };
    window.addEventListener('afterprint', limpiar);
    setTimeout(function () { window.print(); }, 300);   // deja cargar el logo antes de imprimir
  }

  // ---------- ajustes (se guardan en la planilla) ----------
  function cel(clase, v, paso) { return '<td><input class="' + clase + '" type="number" min="0" step="' + (paso || 'any') + '" value="' + esc(v) + '"></td>'; }
  function r2(x) { return Math.round(Number(x) * 1e6) / 1e6; }
  var pinAdmin = '', ultimaActividad = Date.now();
  function bloquearAjustes() { pinAdmin = ''; if (!$('tab-ajustes').hidden) abrirAjustes(); }
  setInterval(function () { if (pinAdmin && Date.now() - ultimaActividad > 10 * 60 * 1000) bloquearAjustes(); }, 30000);
  ['click', 'keydown', 'input'].forEach(function (ev) { document.addEventListener(ev, function () { ultimaActividad = Date.now(); }, true); });
  function abrirAjustes() {
    $('ajBloqueo').hidden = !!pinAdmin;
    $('ajContenido').hidden = !pinAdmin;
    $('ajPin').value = '';
    msg('msgPin', '');
    if (pinAdmin) llenarAjustes();
  }
  function entrarAjustes() {
    var pin = $('ajPin').value.trim();
    if (!pin) return;
    $('ajEntrar').disabled = true;
    postApi('verificarPin', { pin: pin }).then(function () {
      pinAdmin = pin; abrirAjustes();
    }).catch(function (e) { msg('msgPin', e.message, 'error'); })
      .then(function () { $('ajEntrar').disabled = false; });
  }
  function llenarAjustes() {
    if (!cfg) return;
    var a = cfg.ajustes;
    $('ajElectricidad').value = a.electricidad; $('ajManual').value = a.trabajoManual; $('ajDiseno').value = a.diseno;
    $('ajCargo').value = a.cargoFijo;
    $('ajHorasDia').value = a.horasDia; $('ajDiasMes').value = a.diasMes; $('ajUso').value = r2(a.usoPct * 100);
    $('ajGastosLista').innerHTML = (cfg.gastos || []).map(function (g, i) {
      return '<label>' + esc(g.nombre) + ' ($) <input class="gMonto" data-i="' + i + '" type="number" min="0" step="any" value="' + esc(g.monto) + '"></label>';
    }).join('');
    totalesGastos();
    $('ajGastosPct').value = r2((a.gastosPct === undefined || a.gastosPct === '' ? 1 : a.gastosPct) * 100);
    $('ajMetodo').value = a.metodo; $('ajGanancia').value = r2(a.ganancia * 100);
    $('ajImpresoras').innerHTML = cfg.impresoras.map(function (p) {
      return '<tr><td>' + esc(p.nombre) + '</td>' + cel('iCant', p.cantidad) + cel('iConsumo', p.consumo) + cel('iValor', p.valor) + cel('iResidual', p.residual) + cel('iVida', p.vida) + cel('iMant', p.mantenimiento) + '<td>' + $$(Number(p.vida) > 0 ? (Number(p.valor) - Number(p.residual)) / Number(p.vida) : 0) + '</td></tr>';
    }).join('');
    $('ajMateriales').innerHTML = cfg.materiales.map(function (m) {
      return '<tr><td>' + esc(m.nombre) + '</td>' + cel('mRecargo', r2(m.recargo * 100)) + cel('mDesgaste', r2(m.desgaste * 100)) + '</tr>';
    }).join('');
    totalesGastos();
    msg('msgAjustes', '');
  }
  function totalesGastos() {
    var t = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#ajGastosLista .gMonto'), function (i) { t += Number(i.value) || 0; });
    var nImp = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#ajImpresoras .iCant'), function (i) { nImp += Number(i.value) || 0; });
    var h = nImp * (Number($('ajHorasDia').value) || 0) * (Number($('ajDiasMes').value) || 0) * (Number($('ajUso').value) || 0) / 100;
    $('ajCantTotal').textContent = r2(nImp);
    $('ajHorasCalc').textContent = r2(h);
    var pct = $('ajGastosPct').value === '' ? 100 : Number($('ajGastosPct').value);
    $('ajGastosTotal').textContent = $$(t);
    $('ajGastosAsig').textContent = $$(t * pct / 100);
    $('ajGastoHora2').textContent = $$(h > 0 ? t * pct / 100 / h : 0);
  }
  function leerAjustes() {
    var v = function (id) { return $(id).value; };
    var col = function (tr, c) { return tr.querySelector('.' + c).value; };
    return {
      ajustes: {
        electricidad: v('ajElectricidad'), trabajoManual: v('ajManual'), diseno: v('ajDiseno'),
        gastosPct: v('ajGastosPct') === '' ? '' : Number(v('ajGastosPct')) / 100,
        horasDia: v('ajHorasDia'), diasMes: v('ajDiasMes'), usoPct: v('ajUso') === '' ? '' : Number(v('ajUso')) / 100,
        cargoFijo: v('ajCargo'),
        metodo: v('ajMetodo'), ganancia: v('ajGanancia') === '' ? '' : Number(v('ajGanancia')) / 100
      },
      gastos: Array.prototype.map.call(document.querySelectorAll('#ajGastosLista .gMonto'), function (i) { return { monto: i.value }; }),
      impresoras: Array.prototype.map.call($('ajImpresoras').children, function (tr) {
        return { cantidad: col(tr, 'iCant'), consumo: col(tr, 'iConsumo'), valor: col(tr, 'iValor'), residual: col(tr, 'iResidual'), vida: col(tr, 'iVida'), mantenimiento: col(tr, 'iMant') };
      }),
      materiales: Array.prototype.map.call($('ajMateriales').children, function (tr) {
        return { recargo: col(tr, 'mRecargo') === '' ? '' : Number(col(tr, 'mRecargo')) / 100, desgaste: col(tr, 'mDesgaste') === '' ? '' : Number(col(tr, 'mDesgaste')) / 100 };
      })
    };
  }
  function guardarAjustes() {
    $('ajGuardar').disabled = true;
    msg('msgAjustes', 'Guardando…');
    postApi('guardarConfig', { config: leerAjustes(), pin: pinAdmin }).then(function (d) {
      cfg = d.config; guardar('cfgCache', JSON.stringify(cfg));
      armarCampos(); llenarAjustes();
      msg('msgAjustes', 'Guardado en la planilla.', 'ok');
    }).catch(function (e) {
      msg('msgAjustes', 'No se pudo guardar: ' + e.message, 'error');
      if (/PIN|intentos/.test(e.message)) { pinAdmin = ''; abrirAjustes(); msg('msgPin', e.message, 'error'); }
    }).then(function () { $('ajGuardar').disabled = false; });
  }

  // ---------- pestañas ----------
  function mostrarTab(t) {
    ['cotizar', 'historial', 'ajustes', 'conexion'].forEach(function (x) { $('tab-' + x).hidden = x !== t; });
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
      b.classList.toggle('activa', b.dataset.tab === t);
    });
    if (t === 'historial') cargarHistorial();
    if (t === 'ajustes') abrirAjustes();
  }

  // ---------- arranque ----------
  document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
      b.addEventListener('click', function () { mostrarTab(b.dataset.tab); });
    });
    // delegación: también vale para las filas de colores, que se crean después
    $('tab-cotizar').addEventListener('input', function (e) {
      if (e.target.id === 'porcentaje') e.target.dataset.tocado = '1';
      recalcular();
    });
    iniciarNegocio();
    $('ajGuardar').addEventListener('click', guardarAjustes);
    $('ajEntrar').addEventListener('click', entrarAjustes);
    $('ajBloquear').addEventListener('click', bloquearAjustes);
    ['ajHorasDia', 'ajDiasMes', 'ajUso'].forEach(function (id) { $(id).addEventListener('input', totalesGastos); });
    $('ajImpresoras').addEventListener('input', totalesGastos);
    $('ajGastosPct').addEventListener('input', totalesGastos);
    $('ajGastosLista').addEventListener('input', totalesGastos);
    $('modoPinOk').addEventListener('click', function () { var p = $('modoPin').value.trim(); if (p) salirModoEmpleado(p); });
    $('modoPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') { var p = $('modoPin').value.trim(); if (p) salirModoEmpleado(p); } });
    $('modoPinCancel').addEventListener('click', function () { $('modoPinBox').hidden = true; $('modoPin').value = ''; });
    $('ajPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') entrarAjustes(); });
    // modo empleado: oculta costos y ganancia; para sacarlo hace falta el PIN
    document.body.classList.toggle('empleado', leer('modoEmpleado') === '1');
    $('modoEmpleado').checked = leer('modoEmpleado') === '1';
    $('modoEmpleado').addEventListener('change', function () {
      if ($('modoEmpleado').checked) {
        guardar('modoEmpleado', '1'); document.body.classList.add('empleado'); msg('msgModo', 'Modo empleado activado.', 'ok');
        return;
      }
      // para salir del modo empleado: si ya se desbloqueó Ajustes no vuelve a pedir; si no, campo PIN oculto
      if (pinAdmin) { salirModoEmpleado(pinAdmin); return; }
      $('modoEmpleado').checked = true;
      $('modoPinBox').hidden = false; $('modoPin').value = ''; $('modoPin').focus();
    });
    $('ajRecargar').addEventListener('click', function () { cargarConfig().then(llenarAjustes); });
    $('actualizarApp').addEventListener('click', function () {
      var p = [];
      if (navigator.serviceWorker) p.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
      if (window.caches) p.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
      Promise.all(p).then(function () { location.reload(); });
    });
    $('guardar').addEventListener('click', guardarCotizacion);
    $('nueva').addEventListener('click', nuevaCotizacion);
    $('filasHistorial').addEventListener('click', function (e) {
      var b = e.target.closest('.btnPdf'); if (b) abrirPresupuesto(filasCache[Number(b.dataset.i)]);
      var be = e.target.closest('.btnEd'); if (be) abrirHist('editar', filasCache[Number(be.dataset.i)]);
      var bd = e.target.closest('.btnDel'); if (bd) abrirHist('eliminar', filasCache[Number(bd.dataset.i)]);
    });
    $('pGenerar').addEventListener('click', generarPresupuesto);
    $('hOk').addEventListener('click', confirmarHist);
    $('hCancel').addEventListener('click', function () { $('dlgHist').hidden = true; });
    $('hPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') confirmarHist(); });
    $('pCerrar').addEventListener('click', function () { $('dlgPres').hidden = true; });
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
