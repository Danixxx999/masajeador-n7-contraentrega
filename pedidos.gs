/* Recibe los pedidos de la landing y los guarda en tu Google Sheets, una fila por pedido.
   Pasos en LEEME.txt */
const COLUMNAS = ['Fecha', 'Pedido', 'Nombre', 'Celular', 'Departamento', 'Ciudad', 'Dirección', 'Barrio o detalle', 'Cantidad', 'Total', 'Estado'];

function doPost(e) {
  const candado = LockService.getScriptLock();
  try {
    candado.waitLock(20000);
    const o = JSON.parse(e.postData.contents);
    if (!o.id || !o.nombre || !/^3\d{9}$/.test(o.celular) || !o.direccion || !o.ciudad) return responder({ ok: false });
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (!hoja.getLastRow()) hoja.appendRow(COLUMNAS);

    // Si el cliente tocó dos veces, el pedido queda una sola vez
    const desde = Math.max(1, hoja.getLastRow() - 200);
    const ids = hoja.getRange(desde, 2, hoja.getLastRow() - desde + 1, 1).getValues().flat();
    if (ids.includes(o.id)) return responder({ ok: true });

    const t = v => { v = String(v || '').slice(0, 200); return /^[=+\-@]/.test(v) ? "'" + v : v; };
    hoja.appendRow([new Date(), t(o.id), t(o.nombre), t(o.celular), t(o.departamento), t(o.ciudad), t(o.direccion), t(o.detalle), Number(o.cantidad), Number(o.total), 'Por confirmar']);
    return responder({ ok: true });
  } catch (err) {
    return responder({ ok: false });
  } finally {
    candado.releaseLock();
  }
}
function responder(r) {
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
