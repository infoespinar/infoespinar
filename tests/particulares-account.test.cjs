const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const data=[['Anuncio JSON','PIN firmado','Intentos','Bloqueo','Contacto firmado']];
const sheet={
  getDataRange(){return {getValues:()=>data.map(row=>Array.from({length:Math.max(...data.map(x=>x.length))},(_,i)=>row[i]??''))}},
  getRange(r,c,h=1,w=1){return {getValue:()=>data[r-1][c-1]??'',setValue(v){data[r-1][c-1]=v},setValues(arr){for(let i=0;i<h;i++)for(let j=0;j<w;j++)data[r+i-1][c+j-1]=arr[i][j]}}},
  appendRow(row){data.push(row)},deleteRow(r){data.splice(r-1,1)}
};
let reply,fetches=0;
const ctx=vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='SECRET'?'test-secret':'db'})},
  SpreadsheetApp:{openById:()=>({getSheets:()=>[sheet]}),flush(){}},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  Utilities:{getUuid:()=>crypto.randomUUID(),base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'),computeHmacSha256Signature:(v,k)=>crypto.createHmac('sha256',k).update(v).digest(),base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:b=>({getDataAsString:()=>Buffer.from(b).toString()})},
  UrlFetchApp:{fetch(){fetches++;return {getResponseCode:()=>reply?200:400,getContentText:()=>JSON.stringify(reply)}}},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType(){return JSON.parse(t)}})}
});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../apps-script/particulares/Code.gs'),'utf8'),ctx);
const run=(fn,...args)=>ctx[fn](...args);
const base={action:'create',titulo:'MESA',descripcion:'Descripción',contacto:'600100100',precio:'5',estado:'USADO',recogida:'EL ESPINAR',privacy:'yes',withoutPhoto:'yes'};
const post=p=>run('doPost',{contentLength:100,parameter:{version:'2',...p}});
const now=Math.floor(Date.now()/1000),token=(sub='alice',extra={})=>'e30.'+Buffer.from(JSON.stringify({aud:'infoespinar',iss:'https://securetoken.google.com/infoespinar',sub,iat:now,exp:now+3600,auth_time:now-5,...extra})).toString('base64url')+'.signature';
const login=(uid,extra={})=>{reply={users:[{localId:uid,emailVerified:true,validSince:now-100,...extra}]};return token(uid)};
let guest=post(base);assert.equal(guest.status,'ok');assert.equal(guest.accountLinked,false);
const id=JSON.parse(data[1][0]).id;
assert.equal(post({action:'verify',id,pin:guest.pin}).verified,true);
assert.equal(post({action:'verify',id,pin:'abcdef'}).status,'PIN');
assert.equal(post({action:'claim',id,pin:guest.pin}).status,'AUTH');
let alice=login('alice');
assert.equal(post({action:'claim',id,pin:guest.pin,idToken:alice}).status,'ok');
assert.equal(data[0][5],'Cuenta firmada');
assert.equal(post({action:'mine',idToken:alice}).ids[0],id);
assert.equal(post({action:'verify',id,idToken:alice}).verified,true);
assert.equal(post({...base,action:'edit',id,idToken:alice,titulo:'MESA NUEVA'}).status,'ok');
assert.equal(post({action:'mine',idToken:alice}).ids[0],id);
let bob=login('bob');
assert.equal(post({action:'verify',id,idToken:bob}).status,'PIN');
assert.equal(post({action:'delete',id,idToken:bob}).status,'PIN');
assert.equal(post({action:'claim',id,idToken:bob,pin:guest.pin}).status,'OWNED');
assert.equal(post({action:'mine',idToken:bob}).ids.length,0);
assert.equal(post({...base,contacto:'600100101',idToken:bob}).accountLinked,true);
const publicAds=run('doGet',{parameter:{version:'2'}});
assert.equal(publicAds.accountVersion,1);
assert.ok(!JSON.stringify(publicAds).includes('owner:'));
assert.ok(!JSON.stringify(publicAds).includes(guest.pin));
assert.equal(post({action:'mine',idToken:token('bob',{aud:'other'})}).status,'AUTH');
assert.equal(post({action:'mine',idToken:token('bob',{exp:now-1})}).status,'AUTH');
reply=null;assert.equal(post({action:'mine',idToken:bob}).status,'AUTH');
bob=login('bob',{emailVerified:false});assert.equal(post({action:'mine',idToken:bob}).status,'AUTH');
bob=login('bob',{disabled:true});assert.equal(post({action:'mine',idToken:bob}).status,'AUTH');
bob=login('bob',{validSince:now});assert.equal(post({action:'mine',idToken:bob}).status,'AUTH');
alice=login('alice');assert.equal(post({action:'delete',id,idToken:alice}).status,'ok');
const bobId=JSON.parse(data[1][0]).id;
assert.equal(post({action:'delete',id:bobId,idToken:alice}).status,'PIN');
console.log('PASS: invitado, PIN, vinculación, cuenta propia, edición y borrado, cuenta ajena, tokens inválidos, privacidad y migración.');
