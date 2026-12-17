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
    rows_(sheet).reverse().forEach(row=>{
      if (row.ad.created <= Date.now()-60*DAY) sheet.deleteRow(row.index);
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
  return json_(e.parameter.version==='2' ? {version:2,ads} : ads);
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
  if (!['create','edit','delete'].includes(p.action)) return invalid;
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
    if (p.action==='delete') {
      sheet.deleteRow(row.index);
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
    const upload = UrlFetchApp.fetch('https://api.imgbb.com/1/upload',{
      method:'post',muteHttpExceptions:true,
      payload:{key:props.getProperty('IMGBB_KEY'),image:p.photo,
        expiration:String(Math.max(60,Math.ceil(((create?now:row.ad.created)+60*DAY-now)/1000)))}
    });
    if (upload.getResponseCode()!==200) return {status:'PHOTO'};
    const result = JSON.parse(upload.getContentText());
    if (!result.success || !/^https:\/\/i\.ibb\.co\//.test(result.data.url)) return {status:'PHOTO'};
    imagen = result.data.url;
  }
  if (!imagen) return invalid;
  const id = create ? Utilities.getUuid() : row.ad.id;
  const ad = {id,created:create?now:row.ad.created,titulo,descripcion,precio:Number(p.precio),
    contacto:p.contacto,recogida:p.recogida,estado:p.estado,imagen};
  if (!create) {
    sheet.getRange(row.index,1,1,5).setValues([[JSON.stringify(ad),row.cells[1],0,0,phone]]);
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
