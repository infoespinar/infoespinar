import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const backend = loadSource('apps-script/particulares/Code.gs');
const html = loadSource('particulares.html');
function loadSource(path) { return fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'); }

const valid = {titulo:'Mesa',descripcion:'De madera',contacto:'612345678',precio:'25',estado:'USADO',recogida:'EL ESPINAR',privacy:'yes'};
const image1='https://i.ibb.co/example/one.jpg',image2='https://i.ibb.co/example/two.jpg',image3='https://i.ibb.co/example/three.jpg';
let nextId=0;
function server() {
  let records=[]; const removed=[], uploads=[];
  const sheet = {
    appendRow(row) { records.push([...row]); },
    getDataRange() {return {getValues:()=>[[],...records]};},
    deleteRow(index) {records.splice(index-2,1);},
    getRange(row,col) {return {
      setValues([values]) {records[row-2].splice(col-1,values.length,...values);},
      getValue() {return row===1 && col===6 ? 'Cuenta firmada' : '';},
    };},
  };
  const ctx=vm.createContext({
    PropertiesService:{getScriptProperties:()=>({getKeys:()=>[]})},
    SpreadsheetApp:{flush(){}},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    Utilities:{getUuid:()=> (0x12345678+(++nextId)).toString(16)+'-0000-0000-0000-000000000000'},
    ContentService:{MimeType:{JSON:'json'},createTextOutput(text){return {setMimeType(){return JSON.parse(text);}};}},
  });
  vm.runInContext(backend,ctx);
  Object.assign(ctx,{
    db_:()=>sheet, sign_:str=>'signed:'+str,
    subirFoto_:photo=>{ uploads.push(photo); return photo==='/9j/bad'?{status:'error'}:{status:'ok',url:photo==='/9j/one'?image1:photo==='/9j/three'?image3:image2}; },
    cloudUpload_:()=>({status:'error'}),
    removeCloud_:url=>removed.push(url),
  });
  return {ctx, uploads, removed, ads:()=>records.map(r=>JSON.parse(r[0])), save:(params,owner)=>ctx.save_(params,owner)};
}
{
  const {ctx,uploads,removed,ads,save}=server();
  assert.equal(ctx.doGet({parameter:{version:'2'}}).maxPhotos,2);
  assert(Array.isArray(ctx.doGet({parameter:{}})));
  const created=save({...valid,action:'create',photo:'/9j/one',photo2:'/9j/two'},'test-owner');
  assert.equal(created.status,'ok');
  assert.equal(created.accountLinked,true);
  assert.deepEqual([ads()[0].imagen,ads()[0].imagen2],[image1,image2]);
  const edit={...valid,action:'edit',id:ads()[0].id};
  assert.equal(save({...edit,removePhoto2:'yes'}).status,'PIN');
  assert.equal(save({...edit,titulo:'Mesa editada'},'test-owner').status,'ok');
  assert.equal(ads()[0].imagen2,image2);
  assert.equal(save({...edit,pin:created.pin,removePhoto:'yes'}).status,'ok');
  assert.deepEqual([ads()[0].imagen,ads()[0].imagen2],[image2,undefined]);
  assert.deepEqual(removed,[image1]);
  assert.equal(save({action:'delete',id:edit.id},'test-owner').status,'ok');
  assert.deepEqual(removed,[image1,image2]);
  assert.equal(ads().length,0);
  assert.equal(uploads.length,2);
}
{
  const {ads,save,removed,uploads}=server();
  assert.equal(save({...valid,action:'create',photo:'/9j/one',photo2:'bad data'}).status,'INVALID');
  assert.equal(uploads.length,0);
  const c=save({...valid,action:'create',photo:'/9j/one'});
  const edit={...valid,action:'edit',id:ads()[0].id,pin:c.pin};
  assert.equal(ads()[0].imagen,image1);
  assert.equal(ads()[0].imagen2,undefined);
  assert.equal(save({...edit,photo:'/9j/two',photo2:'/9j/bad'}).status,'PHOTO');
  assert.equal(ads()[0].imagen,image1);
  assert.equal(ads()[0].imagen2,undefined);
  assert.equal(removed.includes(image1),false);
  assert.equal(removed.includes(image2),true);
  assert.equal(save({...edit,photo2:'/9j/two'}).status,'ok');
  assert.deepEqual([ads()[0].imagen,ads()[0].imagen2],[image1,image2]);
  assert.equal(save({...edit,photo2:'/9j/three'}).status,'ok');
  assert.deepEqual([ads()[0].imagen,ads()[0].imagen2],[image1,image3]);
  assert.equal(removed.at(-1),image2);
  assert.equal(save({...edit,removePhoto2:'yes'}).status,'ok');
  assert.equal(ads()[0].imagen2,undefined);
  assert.equal(removed.at(-1),image3);
  assert.equal(ads()[0].imagen,image1);
}
{
  const {ctx,ads,save,removed}=server();
  assert.equal(save({...valid,action:'create',withoutPhoto:'yes'}).status,'ok');
  assert.equal(ads()[0].imagen,'');
  assert.equal(save({...valid,contacto:'612345679',action:'create',photo2:'/9j/two'}).status,'ok');
  assert.equal(ads()[1].imagen,image2);
  assert.equal(ads()[1].imagen2,undefined);
  assert.equal(save({...valid,contacto:'612345680',action:'create',photo:'/9j/one',photo2:'/9j/two'}).status,'ok');
  const realNow=vm.runInContext('Date.now()',ctx);
  vm.runInContext('Date.now=()=>'+(realNow+61*86400000),ctx);
  ctx.expireAds();
  assert.equal(ads().length,0);
  assert.equal(removed.filter(url=>url===image1).length,1);
  assert.equal(removed.filter(url=>url===image2).length,2);
}

class Element {
  constructor(tag='div'){ this.tagName=tag; this.children=[]; this.style={}; this.classList={add(){},toggle(){}};this.files=[];this.options=[];this.attributes={};}
  append(...items){this.children.push(...items);}
  prepend(...items){this.children.unshift(...items);}
  add(item){this.options.push(item);}
  setAttribute(n,v){this.attributes[n]=v;}
  removeAttribute(n){delete this[n];}
  replaceChildren(...items){this.children=items;}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Element()]));
assert.equal(elements.imagen2.files.length,0);
const frontend = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
new vm.Script(frontend);
const routines=frontend.slice(frontend.indexOf('function imageOK('),frontend.indexOf('const normalize ='));
const frontCtx=vm.createContext({
  URL, $:id=>elements[id], Image:Element, document:{createElement:t=>new Element(t)},
  ownedIds:{has:()=>false}, accountEnabled:()=>false, Tablon:{age:()=>'',share:()=>''}, SOLD:'[VENDIDO]',
});
vm.runInContext(frontend.slice(frontend.indexOf('function node('),frontend.indexOf('async function request('))+
  'let gallery={};\n'+routines,frontCtx);
const ad={...valid,id:'test',created:Date.now(),sold:false,imagen:image1,imagen2:image2};
const tile=frontCtx.card(ad);
const [mainImage,photoButton]=tile.children[0].children;
assert.equal(photoButton.textContent,'2 fotos');
mainImage.onclick();
assert.equal(elements.modal.open,true);
assert.equal(elements.imgGrande.src,image1);
frontCtx.galleryPhoto(1);
assert.equal(elements.imgGrande.src,image2);
assert.equal(elements.photoCount.textContent,'2 de 2');
assert.equal(elements.photoNav.hidden,false);
assert.equal(frontCtx.card({...ad,imagen2:''}).children[0].children.length,1);
assert.equal(frontCtx.card({...ad,imagen:'',imagen2:''}).children[0].children.length,0);
frontCtx.showGallery(ad,[image1]);
assert.equal(elements.photoNav.hidden,true);
assert.equal(frontCtx.photoURLs({...ad,imagen2:'https://example.org/a.jpg'}).length,1);
// Run the actual form submit handler with mocked images and network.
const testForm = elements.form;
testForm.reportValidity=()=>true;
Object.entries(valid).forEach(([id,value])=>{if(elements[id])elements[id].value=String(value);});
elements.sale.value='available';
elements.email.value='';
elements.associateAccount.checked=false;
elements.feedback.textContent='';
const requests=[];
const submitContext=vm.createContext({
  $:id=>elements[id], form:testForm, URLSearchParams, SOLD:'[VENDIDO]',
  keys:['titulo','estado','descripcion','precio','recogida','contacto'],
  busy:false, editing:null, twoPhotos:true, optionalPhoto:true,
  editAccountUid:'', formAccountUid:'', editPin:'',
  compress:async file=>file.buffer,
  request:async params=>{requests.push(params);return {status:'ok',pin:'123456'};},
  closeForm(){}, loadAds:async()=>{},
  node:(tag,value)=>({tag,value}), action:(label,run)=>({label,run}),
});
elements.clear.click=()=>{};
elements.result.scrollIntoView=()=>{};
const slotsJS=frontend.slice(frontend.indexOf('const photoSlots ='),frontend.indexOf('let gallery ='));
const submitJS=frontend.slice(frontend.indexOf('form.onsubmit ='),frontend.indexOf('for (const [dest,src,title]'));
vm.runInContext(slotsJS+submitJS,submitContext);
elements.imagen.files=[{buffer:'/9j/one'}];
elements.imagen2.files=[{buffer:'/9j/two'}];
const event={preventDefault(){}};
await testForm.onsubmit(event);
assert.equal(requests[0].photo,'/9j/one');
assert.equal(requests[0].photo2,'/9j/two');
submitContext.editing=ad;
submitContext.editPin='123456';
elements.imagen.files=[];
elements.imagen2.files=[];
elements.removePhoto2.checked=true;
await testForm.onsubmit(event);
assert.equal(requests[1].action,'edit');
assert.equal(requests[1].pin,'123456');
assert.equal(requests[1].removePhoto2,'yes');
assert.equal(requests[1].photo,undefined);
assert.equal(requests[1].photo2,undefined);
submitContext.twoPhotos=false;
elements.imagen2.files=[{buffer:'/9j/two'}];
await testForm.onsubmit(event);
assert.equal(requests[2].photo2,undefined);
assert.equal(requests[2].removePhoto2,undefined);
console.log('PASS: form create/edit payload, feature gate, gallery, backend compatibility, validation, rollback, removal and expiry.');
