// Instalar en un proyecto privado. No compartir la hoja ni las propiedades.
const DAY = 86400000;
const props = PropertiesService.getScriptProperties();
function setup() {
  if (!props.getProperty('IMGBB_KEY')) throw Error('Configura IMGBB_KEY');
  if (!props.getProperty('ADS_DB')) {
    const db = SpreadsheetApp.create('InfoEspinar · Particulares v2 (privado)');
    db.getSheets()[0].appendRow(['Anuncio JSON','PIN firmado','Intentos','Bloqueo','Contacto firmado']);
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
        removeCloud_(row.ad.imagen);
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
  return json_(e.parameter.version==='2' ? {version:2,ads,optionalPhoto:true} : ads);
}
function doPost(e) {
  try {
    if (e.contentLength>6000000 || e.parameter.version!=='2') return json_({version:2,status:'INVALID'});
    return json_(Object.assign({version:2},lock_(()=>save_(e.parameter))));
  } catch (err) { return json_({version:2,status:'ERROR'}); }
}
function save_(p) {
  const invalid = {status:'INVALID'};
  const now = Date.now();
  const sheet = db_();
  const rows = rows_(sheet);
  const create = p.action==='create';
  if (!['create','edit','delete','verify'].includes(p.action)) return invalid;
  let row;
  if (!create) {
    row = rows.find(r=>r.ad.id===p.id && r.ad.created>now-60*DAY);
    if (!row || !/^\d{6}$/.test(p.pin||'')) return {status:'PIN'};
    if (Number(row.cells[3])>now) return {status:'LIMIT'};
    if (sign_(p.id+':'+p.pin)!==row.cells[1]) {
      const tries = Number(row.cells[2])+1;
      sheet.getRange(row.index,3,1,2).setValues([tries>=5 ? [0,now+900000] : [tries,0]]);
      return {status:'PIN'};
    }
    if (p.action==='verify') {
      sheet.getRange(row.index,3,1,2).setValues([[0,0]]);
      return {status:'ok',verified:true};
    }
    if (p.action==='delete') {
      sheet.deleteRow(row.index);
      removeCloud_(row.ad.imagen);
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
  let imagen = create ? '' : row.ad.imagen;
  if (p.photo) {
    if (p.photo.length>4000000 || !p.photo.startsWith('/9j/')) return invalid;
    const seconds = Math.max(60, Math.ceil(((create ? now : row.ad.created)+60*DAY-now)/1000));
    let upload = subirFoto_(p.photo,seconds);
    if (upload.status !== 'ok') upload = cloudUpload_(p.photo);
    if (upload.status !== 'ok') return {status:'PHOTO'};
    imagen = upload.url;
  }
  if (!imagen && create && p.withoutPhoto!=='yes') return invalid;
  const id = create ? Utilities.getUuid() : row.ad.id;
  const ad = {id,created:create?now:row.ad.created,titulo,descripcion,precio:Number(p.precio),
    contacto:p.contacto,recogida:p.recogida,estado:p.estado,imagen};
  if (!create) {
    sheet.getRange(row.index,1,1,5).setValues([[JSON.stringify(ad),row.cells[1],0,0,phone]]);
    SpreadsheetApp.flush();
    if (imagen !== row.ad.imagen) removeCloud_(row.ad.imagen);
    return {status:'ok'};
  }
  const pin = String(parseInt(Utilities.getUuid().slice(0,8),16)%1000000).padStart(6,'0');
  sheet.appendRow([JSON.stringify(ad),sign_(id+':'+pin),0,0,phone]);
  SpreadsheetApp.flush();
  let sent = false;
  if (email) {
    try {
      MailApp.sendEmail(email,'InfoEspinar · PIN de tu anuncio','Tu PIN para editar o borrar tu anuncio es '+pin+'. No lo compartas. El anuncio caduca en 60 días.');
      sent = true;
    } catch (err) { sent = false; }
  }
  return {status:'ok',pin,sent};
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
