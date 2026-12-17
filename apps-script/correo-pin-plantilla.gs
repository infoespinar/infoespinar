// Plantilla de correo del PIN para los Apps Script de InfoEspinar.
// Pegar en el proyecto y llamar a enviarPinSeccion_ sustituyendo el MailApp.sendEmail actual.
// Acentos: empleo #3B4FA0 · compartir coche #B45309 · actividades #0D7A68 · compra-venta #1E7A3C · cartelera #7A2E5A
function escaparHtmlPin_(texto) {
  return String(texto).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
// opciones: {seccion, acento, url, boton, caducidad}  caducidad: texto o '' si no caduca
function enviarPinSeccion_(email,titulo,pin,opciones) {
  const o = opciones || {};
  const acento = o.acento || '#1E7A3C';
  const seccion = o.seccion || 'InfoEspinar';
  const url = o.url || 'https://www.infoespinar.com';
  const boton = o.boton || 'Ir a InfoEspinar';
  const caducidad = o.caducidad ? ' '+o.caducidad : '';
  const asunto = 'InfoEspinar · PIN de tu anuncio';
  const texto = 'Tu anuncio «'+titulo+'» ya está publicado en '+seccion+' de InfoEspinar.\n\n' +
    'Tu PIN para borrarlo es: '+pin+'\n\n' +
    'Guárdalo y no lo compartas: sin él no podrás borrar el anuncio.'+caducidad+'\n\n' +
    seccion+': '+url+'\n\nInfoEspinar, la comunidad que esperabas, en tu mano.';
  const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#F4F1E8;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1E8;padding:24px 12px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFDF8;border-radius:18px;overflow:hidden;border:1px solid #E3DCCB;font-family:Arial,Helvetica,sans-serif;color:#1C2621;">' +
    '<tr><td style="background:#123327;padding:22px 28px;">' +
    '<div style="font-size:24px;font-weight:800;color:#FFFDF8;">InfoEspinar</div>' +
    '<div style="font-size:13px;color:#D8E6DC;margin-top:2px;">'+escaparHtmlPin_(seccion)+'</div></td></tr>' +
    '<tr><td style="padding:28px;">' +
    '<h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;color:#123327;">Tu anuncio ya está publicado</h1>' +
    '<p style="margin:0 0 18px;font-size:15px;line-height:1.6;">«<strong>'+escaparHtmlPin_(titulo)+'</strong>» ya se puede ver en InfoEspinar. Este es tu PIN para borrarlo cuando quieras:</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td align="center" style="background:#F4F1E8;border:2px dashed '+acento+';border-radius:14px;padding:18px 10px;">' +
    '<div style="font-size:12px;font-weight:700;letter-spacing:2px;color:'+acento+';">TU PIN</div>' +
    '<div style="font-size:38px;font-weight:800;letter-spacing:10px;color:#123327;margin-top:4px;">'+pin+'</div>' +
    '</td></tr></table>' +
    '<p style="margin:18px 0 0;font-size:14px;line-height:1.6;">Guárdalo y no lo compartas: sin él no podrás borrar el anuncio.'+escaparHtmlPin_(caducidad)+'</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px auto 4px;"><tr>' +
    '<td style="background:'+acento+';border-radius:999px;"><a href="'+url+'" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;">'+escaparHtmlPin_(boton)+'</a></td>' +
    '</tr></table></td></tr>' +
    '<tr><td style="padding:16px 28px;background:#F4F1E8;border-top:1px solid #E3DCCB;font-size:12px;line-height:1.6;color:#5B665F;">' +
    'Recibes este correo porque publicaste un anuncio en InfoEspinar y dejaste tu email para guardar el PIN.<br>' +
    '<strong style="color:#123327;">InfoEspinar</strong> · La comunidad que esperabas, en tu mano.</td></tr>' +
    '</table></td></tr></table></body></html>';
  MailApp.sendEmail({to:email,subject:asunto,body:texto,htmlBody:html,
    name:'InfoEspinar',replyTo:'infoespinaroficial@gmail.com'});
}
// Ejemplos de llamada:
// Empleo:      enviarPinSeccion_(email,titulo,pin,{seccion:'Empleo local',acento:'#3B4FA0',url:'https://www.infoespinar.com/empleo.html',boton:'Ver empleo local'});
// Cocoche:     enviarPinSeccion_(email,titulo,pin,{seccion:'Compartir coche',acento:'#B45309',url:'https://www.infoespinar.com/cocoche.html',boton:'Ver viajes compartidos'});
// Actividades: enviarPinSeccion_(email,titulo,pin,{seccion:'Actividades',acento:'#0D7A68',url:'https://www.infoespinar.com/actividades.html',boton:'Ver actividades'});
