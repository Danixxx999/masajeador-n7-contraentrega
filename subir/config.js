/* ============ LO ÚNICO QUE TIENES QUE CAMBIAR ============ */
window.CONFIG = {
  // Tus 3 precios. El ahorro se calcula solo contra el precio de 1.
  packs: [
    { cantidad: 1, precio: 99900 },
    { cantidad: 2, precio: 179900 },
    { cantidad: 3, precio: 249900 }
  ],

  // A dónde llegan los pedidos. Ver LEEME.txt, punto 2.
  supabase: {
    url: 'https://kdsyljrhrkhwtwdvzchw.supabase.co',
    llave: 'sb_publishable_py1HBNzLIkFJrGgQdDZiEg_YchdblJ3'  // La PUBLICABLE. La secreta NUNCA va aquí.
  },

  // Solo sale como notica de soporte ("¿algún problema? escríbenos"). El pedido
  // NO depende de esto: queda hecho apenas el cliente le da al botón.
  whatsapp: '573193418944',
  pixel: '1177379665031938',     // ID de tu pixel de Meta
  hoja: ''       // Opcional: Google Sheets, por si algún día lo quieres en vez de Supabase
};
