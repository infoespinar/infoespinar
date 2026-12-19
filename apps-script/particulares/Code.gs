// Instalar en un proyecto privado. No compartir la hoja ni las propiedades.
const DAY = 86400000;
const props = PropertiesService.getScriptProperties();
function setup() {
  if (!props.getProperty('IMGBB_KEY')) throw Error('Configura IMGBB_KEY');
  if (!props.getProperty('ADS_DB')) {
    const db = SpreadsheetApp.create('InfoEspinar · Particulares v2 (privado)');
    db.getSheets()[0].appendRow(['Anuncio JSON','PIN firmado','Intentos','Bloqueo','Contacto firmado','Cuenta firmada']);
    props.setProperty('ADS_DB',db.getId());
  }
  if (!props.getProperty('SECRET')) props.setProperty('SECRET',Utilities.getUuid()+Utilities.getUuid());
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='expireAds'))
    ScriptApp.newTrigger('expireAds').timeBased().everyHours(1).create();
}
function db_() {
  return SpreadsheetApp.openById(props.getProperty('ADS_DB')).getSheets()[0];
}
function rows_(sheet) {
  return sheet.getDataRange().getValues().slice(1).map((cells,i)=>({
    cells, index:i+2, ad:JSON.parse(cells[0])
  }));
}
function lock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); }
  finally { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
}
function expireAds() {
  lock_(()=>{
    const sheet = db_();
    props.getKeys().filter(k=>k.startsWith('DELETE_')).slice(0,10)
      .forEach(k=>removeCloud_(props.getProperty(k)));
    rows_(sheet).reverse().forEach(row=>{
      if (row.ad.created <= Date.now()-60*DAY) {
        sheet.deleteRow(row.index);
        removeAdPhotos_(row.ad);
      }
    });
  });
}
function sign_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(value,props.getProperty('SECRET')));
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  const ads = rows_(db_()).map(r=>r.ad).filter(a=>a.created>Date.now()-60*DAY).reverse();
  return json_(e.parameter.version==='2' ? {version:2,ads,optionalPhoto:true,accountVersion:1,maxPhotos:2} : ads);
}
function doPost(e) {
  try {
    if (e.contentLength>6000000 || e.parameter.version!=='2') return json_({version:2,status:'INVALID'});
    const p=e.parameter;
    // Validamos con Firebase fuera del bloqueo de la hoja; jamás confiamos en un UID recibido.
    const owner=p.idToken ? accountOwner_(p.idToken) : '';
    if (p.idToken && !owner) return json_({version:2,status:'AUTH'});
    return json_(Object.assign({version:2},lock_(()=>save_(p,owner))));
  } catch (err) { return json_({version:2,status:'ERROR'}); }
}
// API key pública del proyecto Firebase del foro. Si está restringida a navegadores,
// configura FIREBASE_API_KEY en las propiedades privadas, con acceso solo a Identity Toolkit.
const FIREBASE_PROJECT = 'infoespinar';
const FIREBASE_WEB_KEY = 'AIzaSyBt_zuFyG2Qy3wgULzBzLeeiJLRVjh_zW8';
function accountOwner_(token) {
  try {
    if (typeof token!=='string' || token.length>12000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return '';
    const segment=token.split('.')[1];
    const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(segment+'='.repeat((4-segment.length%4)%4))).getDataAsString());
    const now=Math.floor(Date.now()/1000);
    if (claims.aud!==FIREBASE_PROJECT || claims.iss!=='https://securetoken.google.com/'+FIREBASE_PROJECT ||
        typeof claims.sub!=='string' || !claims.sub || claims.sub.length>128 ||
        !Number.isFinite(claims.exp) || claims.exp<=now || !Number.isFinite(claims.auth_time) ||
        claims.auth_time>now+60 || !Number.isFinite(claims.iat) || claims.iat>now+60) return '';
    const key=props.getProperty('FIREBASE_API_KEY') || FIREBASE_WEB_KEY;
    // Firebase valida la credencial, incluida la firma y el proyecto; no usar solo el JWT decodificado.
    const res=UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(key),{
      method:'post',contentType:'application/json',payload:JSON.stringify({idToken:token}),muteHttpExceptions:true,followRedirects:false
    });
    if(res.getResponseCode()!==200) return '';
    const matches=JSON.parse(res.getContentText()).users;
    const user=Array.isArray(matches)&&matches.length===1 ? matches[0] : null;
    if(!user || user.localId!==claims.sub || user.disabled===true || user.emailVerified!==true ||
       claims.auth_time<Number(user.validSince||0)) return '';
    return 'owner:'+sign_('firebase:'+FIREBASE_PROJECT+':'+user.localId);
  } catch (_) { return ''; }
}
function ownerColumn_(sheet) {
  if (sheet.getRange(1,6).getValue()!=='Cuenta firmada') {
    if (sheet.getRange(1,6).getValue()!=='') throw Error('Columna de cuenta ocupada');
    sheet.getRange(1,6).setValue('Cuenta firmada');
  }
}
function removeAdPhotos_(ad) {
  [...new Set([ad.imagen,ad.imagen2].filter(Boolean))].forEach(removeCloud_);
}
function save_(p,owner='') {
  const invalid = {status:'INVALID'};
  const now = Date.now();
  const sheet = db_();
  const rows = rows_(sheet);
  const create = p.action==='create';
  if (!['create','edit','delete','verify','mine','claim'].includes(p.action)) return invalid;
  if (p.action==='mine') {
    if (!owner) return {status:'AUTH'};
    return {status:'ok',ids:rows.filter(r=>r.cells[5]===owner && r.ad.created>now-60*DAY).map(r=>r.ad.id)};
  }
  if (p.action==='claim' && !owner) return {status:'AUTH'};
  let row;
  if (!create) {
    row = rows.find(r=>r.ad.id===p.id && r.ad.created>now-60*DAY);
    if (!row) return {status:'PIN'};
    const own=!!owner && row.cells[5]===owner;
    if (p.action==='claim' && row.cells[5]) return own ? {status:'ok'} : {status:'OWNED'};
    // El PIN sigue siendo una credencial de recuperación; no permite reasignar una cuenta vinculada.
    if (!own) {
      if (!/^\d{6}$/.test(p.pin||'')) return {status:'PIN'};
      if (Number(row.cells[3])>now) return {status:'LIMIT'};
      if (sign_(p.id+':'+p.pin)!==row.cells[1]) {
        const tries = Number(row.cells[2])+1;
        sheet.getRange(row.index,3,1,2).setValues([tries>=5 ? [0,now+900000] : [tries,0]]);
        return {status:'PIN'};
      }
    }
    if (p.action==='claim') {
      ownerColumn_(sheet);
      sheet.getRange(row.index,6).setValue(owner);
      sheet.getRange(row.index,3,1,2).setValues([[0,0]]);
      return {status:'ok'};
    }
    if (p.action==='verify') {
      sheet.getRange(row.index,3,1,2).setValues([[0,0]]);
      return {status:'ok',verified:true};
    }
    if (p.action==='delete') {
      sheet.deleteRow(row.index);
      removeAdPhotos_(row.ad);
      return {status:'ok'};
    }
  }
  const titulo = (p.titulo||'').trim();
  const descripcion = (p.descripcion||'').trim();
  const email = (p.email||'').trim();
  if (p.privacy!=='yes' || !titulo || titulo.length>90 || !descripcion || descripcion.length>1500 ||
      !/^\d{9}$/.test(p.contacto) || !/^\d{1,7}(\.\d{1,2})?$/.test(p.precio) || Number(p.precio)>9999999 ||
      !['A ESTRENAR','COMO NUEVO','BUEN ESTADO','USADO','PARA RESTAURAR'].includes(p.estado) ||
      !['EL ESPINAR','SAN RAFAEL','LASR','LA ESTACIÓN','GUDILLOS'].includes(p.recogida) ||
      (email && (email.length>254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)))) return invalid;
  const phone = sign_('tel:'+p.contacto);
  if (create && rows.some(r=>r.cells[4]===phone && r.ad.created>now-300000)) return {status:'ANTIFLOOD'};
  const before = create ? ['', ''] : [row.ad.imagen || '',row.ad.imagen2 || ''];
  const candidates = [p.photo,p.photo2];
  const removals = [p.removePhoto==='yes',p.removePhoto2==='yes'];
  if (candidates.some((photo,i)=>photo && (removals[i] || photo.length>4000000 || !photo.startsWith('/9j/')))) return invalid;
  if (create && (removals.some(Boolean) || (!candidates.some(Boolean) && p.withoutPhoto!=='yes'))) return invalid;
  const photos = before.map((url,i)=>removals[i] ? '' : url);
  const added = [];
  const seconds = Math.max(60, Math.ceil(((create ? now : row.ad.created)+60*DAY-now)/1000));
  for (let i=0;i<candidates.length;i++) {
    if (!candidates[i]) continue;
    let upload;
    try {
      upload = subirFoto_(candidates[i],seconds);
      if (upload.status!=='ok') upload=cloudUpload_(candidates[i]);
    } catch (_) {
      upload={status:'error'};
    }
    if (upload.status!=='ok') {
      added.forEach(removeCloud_);
      return {status:'PHOTO'};
    }
    photos[i]=upload.url;
    added.push(upload.url);
  }
  const [imagen='',imagen2=''] = [...new Set(photos.filter(Boolean))];
  const id = create ? Utilities.getUuid() : row.ad.id;
  const ad = {id,created:create?now:row.ad.created,titulo,descripcion,precio:Number(p.precio),
    contacto:p.contacto,recogida:p.recogida,estado:p.estado,imagen};
  if (imagen2) ad.imagen2=imagen2;
  if (!create) {
    sheet.getRange(row.index,1,1,5).setValues([[JSON.stringify(ad),row.cells[1],0,0,phone]]);
    SpreadsheetApp.flush();
    [...new Set(before.filter(url=>url && url!==imagen && url!==imagen2))].forEach(removeCloud_);
    return {status:'ok'};
  }
  const pin = String(parseInt(Utilities.getUuid().slice(0,8),16)%1000000).padStart(6,'0');
  if(owner) ownerColumn_(sheet);
  sheet.appendRow([JSON.stringify(ad),sign_(id+':'+pin),0,0,phone,owner]);
  SpreadsheetApp.flush();
  let sent = false;
  if (email) {
    try {
      enviarPin_(email,titulo,pin,now);
      sent = true;
    } catch (err) { sent = false; }
  }
  return {status:'ok',pin,sent,accountLinked:!!owner};
}


// Correo del PIN con la estética de InfoEspinar. Sin imágenes externas.
function escaparHtml_(texto) {
  return String(texto).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function enviarPin_(email,titulo,pin,creado) {
  const caduca = Utilities.formatDate(new Date(creado+60*DAY),'Europe/Madrid','dd/MM/yyyy');
  const asunto = 'InfoEspinar · PIN de tu anuncio';
  const texto = 'Tu anuncio «'+titulo+'» ya está publicado en InfoEspinar.\n\n' +
    'Tu PIN para editarlo o borrarlo es: '+pin+'\n\n' +
    'Guárdalo y no lo compartas: sin él no podrás editar ni borrar el anuncio.\n' +
    'El anuncio caduca el '+caduca+' (60 días).\n\n' +
    'Compra-venta: https://www.infoespinar.com/particulares.html\n\n' +
    'InfoEspinar, la comunidad que esperabas, en tu mano.';
  const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#F4F1E8;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1E8;padding:24px 12px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFDF8;border-radius:18px;overflow:hidden;border:1px solid #E3DCCB;font-family:Arial,Helvetica,sans-serif;color:#1C2621;">' +
    '<tr><td style="background:#123327;padding:22px 28px;">' +
    '<div style="font-size:24px;font-weight:800;color:#FFFDF8;letter-spacing:.2px;">InfoEspinar</div>' +
    '<div style="font-size:13px;color:#BFE3CD;margin-top:2px;">Compra-venta vecinal</div></td></tr>' +
    '<tr><td style="padding:28px;">' +
    '<h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;color:#123327;">Tu anuncio ya está publicado</h1>' +
    '<p style="margin:0 0 18px;font-size:15px;line-height:1.6;">«<strong>'+escaparHtml_(titulo)+'</strong>» ya se puede ver en la compra-venta de InfoEspinar. Este es tu PIN para editarlo o borrarlo cuando quieras:</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td align="center" style="background:#EFF7F1;border:2px dashed #1E7A3C;border-radius:14px;padding:18px 10px;">' +
    '<div style="font-size:12px;font-weight:700;letter-spacing:2px;color:#1E7A3C;">TU PIN</div>' +
    '<div style="font-size:38px;font-weight:800;letter-spacing:10px;color:#123327;margin-top:4px;">'+pin+'</div>' +
    '</td></tr></table>' +
    '<p style="margin:18px 0 0;font-size:14px;line-height:1.6;">Guárdalo y no lo compartas: sin él no podrás editar ni borrar el anuncio. El anuncio caduca el <strong>'+caduca+'</strong>, a los 60 días de publicarlo.</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px auto 4px;"><tr>' +
    '<td style="background:#1E7A3C;border-radius:999px;"><a href="https://www.infoespinar.com/particulares.html" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;">Ver la compra-venta</a></td>' +
    '</tr></table>' +
    '</td></tr>' +
    '<tr><td style="padding:16px 28px;background:#F4F1E8;border-top:1px solid #E3DCCB;font-size:12px;line-height:1.6;color:#5B665F;">' +
    'Recibes este correo porque publicaste un anuncio en InfoEspinar y dejaste tu email para guardar el PIN.<br>' +
    '<strong style="color:#123327;">InfoEspinar</strong> · La comunidad que esperabas, en tu mano.</td></tr>' +
    '</table></td></tr></table></body></html>';
  MailApp.sendEmail({to:email,subject:asunto,body:texto,htmlBody:html,
    name:'InfoEspinar',replyTo:'infoespinaroficial@gmail.com'});
}

// No registrar la petición, su URL, el archivo ni la respuesta completa.
function subirFoto_(photo, seconds) {
  function fallo(tipo, http, code) {
    const motivo = tipo + (http ? ' HTTP '+http : '') +
      (/^\d{1,6}$/.test(String(code)) ? ' código '+code : '');
    console.warn('ImgBB: '+motivo);
    return {status:'PHOTO',motivo};
  }
  const key = (props.getProperty('IMGBB_KEY') || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  if (!key || /\s/.test(key)) return fallo('Revisa IMGBB_KEY');
  let file;
  try {
    file = Utilities.newBlob(Utilities.base64Decode(photo), 'image/jpeg', 'anuncio.jpg');
  } catch (_) { return fallo('JPEG no válido'); }
  let response;
  try {
    const endpoint = 'https://api.imgbb.com/1/upload?expiration='+seconds+'&key='+encodeURIComponent(key);
    response = UrlFetchApp.fetch(endpoint, {
      method:'post', payload:{image:file}, muteHttpExceptions:true, followRedirects:false
    });
  } catch (_) { return fallo('Fallo de conexión o cuota de Apps Script'); }
  const http = response.getResponseCode();
  let result;
  try { result = JSON.parse(response.getContentText()); } catch (_) {}
  const error = result && result.error || {};
  const message = String(error.message || '');
  if (http === 429 || /rate limit|quota/i.test(message)) return fallo('Límite de subidas',http,error.code);
  if (http === 401 || /api key|invalid key/i.test(message)) return fallo('Revisa IMGBB_KEY',http,error.code);
  if (http === 403) return fallo('Acceso denegado por ImgBB',http,error.code);
  if (!result) return fallo('Respuesta no válida',http);
  if (http<200 || http>=300 || !result.success) {
    const reason = /expir/i.test(message) ? 'Caducidad rechazada' :
      /format|image|file/i.test(message) ? 'Archivo rechazado' : 'Subida rechazada';
    return fallo(reason,http,error.code);
  }
  const data = result.data || {};
  const url = [data.url, data.image && data.image.url, data.display_url]
    .find(value=>typeof value==='string' && /^https:\/\/i\.ibb\.co\/[^\s]+$/i.test(value));
  return url ? {status:'ok',url} : fallo('Falta una URL de imagen compatible',http);
}

// Ejecutar manualmente desde el editor. Solo sube un JPEG de prueba de 10 minutos.
function probarFoto() {
  const test = subirFoto_(jpegPrueba_(),600);
  if (test.status !== 'ok') throw new Error(test.motivo);
  console.log('Foto OK');
}

function jpegPrueba_() { return '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCABAAEADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAMG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AlgFmOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/9k='; }

// Las credenciales solo se guardan en las propiedades privadas del proyecto.
const CLOUD_NAME = 'yek2iuke';
const CLOUD_PATH = 'infoespinar/particulares/';
const CLOUD_ROOT = 'https://res.cloudinary.com/'+CLOUD_NAME+'/image/upload/';
function cloudRequest_(action, fields, file) {
  const key = (props.getProperty('CLOUDINARY_API_KEY') || '').trim();
  const secret = (props.getProperty('CLOUDINARY_API_SECRET') || '').trim();
  if (!key || !secret) return {error:'Faltan propiedades de Cloudinary'};
  const params = Object.assign({timestamp:String(Math.floor(Date.now()/1000))}, fields);
  const base = Object.keys(params).sort().map(k=>k+'='+params[k]).join('&');
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,base+secret,Utilities.Charset.UTF_8);
  params.signature = bytes.map(n=>(n&255).toString(16).padStart(2,'0')).join('');
  params.api_key = key;
  if (file) params.file = file;
  try {
    const res = UrlFetchApp.fetch('https://api.cloudinary.com/v1_1/'+CLOUD_NAME+'/image/'+action,
      {method:'post',payload:params,followRedirects:false,muteHttpExceptions:true});
    const http = res.getResponseCode();
    if (http!==200) return {error:'Cloudinary HTTP '+http};
    return JSON.parse(res.getContentText());
  } catch (_) { return {error:'Cloudinary sin respuesta válida'}; }
}
function cloudId_(url) {
  if (!url || !url.startsWith(CLOUD_ROOT)) return '';
  const path = url.slice(CLOUD_ROOT.length).replace(/^v\d+\//,'');
  return /^infoespinar\/particulares\/[0-9a-f-]{36}\.jpg$/.test(path) ? path.slice(0,-4) : '';
}
function removeCloud_(url) {
  const id = cloudId_(url);
  if (!id) return true;
  const r = cloudRequest_('destroy',{public_id:id,invalidate:'true'});
  const done = r.result==='ok' || r.result==='not found';
  const retry = 'DELETE_'+id.slice(CLOUD_PATH.length);
  if (done) props.deleteProperty(retry);
  else props.setProperty(retry,url);
  return done;
}
function cloudUpload_(photo) {
  const id = CLOUD_PATH+Utilities.getUuid();
  const file = Utilities.newBlob(Utilities.base64Decode(photo),'image/jpeg','anuncio.jpg');
  const result = cloudRequest_('upload',{public_id:id,overwrite:'false',format:'jpg'},file);
  if (result.public_id===id && cloudId_(result.secure_url)===id)
    return {status:'ok',url:result.secure_url};
  if (result.public_id===id) removeCloud_(CLOUD_ROOT+id+'.jpg');
  const motivo = typeof result.error==='string' ? result.error : 'Revisa la configuración de Cloudinary';
  console.warn(motivo);
  return {status:'PHOTO',motivo};
}
function probarCloudinary() {
  const result = cloudUpload_(jpegPrueba_());
  if (result.status!=='ok') throw Error(result.motivo);
  if (!removeCloud_(result.url)) throw Error('Subida correcta. Borrado pendiente.');
  console.log('Cloudinary OK: foto subida y eliminada');
}
