const {chromium}=require("playwright"),fs=require("fs"),assert=require("node:assert/strict");
(async()=>{
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const p=await browser.newPage(),errors=[];
 p.setDefaultTimeout(4500);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 p.on("dialog",async d=>{console.log(d.message());await d.accept()});
 let html=fs.readFileSync('foro.html','utf8').replace(/import \{\s+getAuth,[\s\S]*?firebase-auth.js";/,'')
 .replace('  getFirestore,','  connectFirestoreEmulator, getFirestore,')
 .replace(/const appFirebase[\s\S]+?const MAX_IMAGE_BYTES/, `
 const appFirebase=initializeApp({projectId:"demo-foro",apiKey:"fake",appId:"demo"});
 const db=getFirestore(appFirebase);
 const uid="mod";
 connectFirestoreEmulator(db,"127.0.0.1",8899,{mockUserToken:{sub:uid,email_verified:true}});
 const auth={currentUser:{uid,emailVerified:true,providerData:[]}};
 const onAuthStateChanged=(a,cb)=>cb(a.currentUser);
 const MAX_IMAGE_BYTES`);
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.host==='127.0.0.1:8899'&&u.pathname!=='/foro.html')return r.continue();
  if(u.host==="127.0.0.1:8899")return r.fulfill({contentType:"text/html",body:html});
  if(u.hostname==="www.gstatic.com")return r.fulfill({headers:{"access-control-allow-origin":"*"},contentType:"application/javascript",body:fs.readFileSync((process.env.SDK||'.')+'/'+u.pathname.split('firebase-').pop())});
  return r.abort()
 });
 await p.goto('http://127.0.0.1:8899/foro.html');
 const click=t=>p.getByRole('button',{name:t,exact:true}).first().click();
 const submit=async()=>{await p.fill('#reasonForm textarea','Prueba');await click('Confirmar')};
 await p.waitForSelector('[data-topic]');
 await p.selectOption('#sort','activity');await p.waitForSelector('[data-topic]');
 await p.click('[data-topic] h2 a');await p.waitForSelector('.post-card');
 await p.click('.reportPost');await submit();
 await p.click('#moderation');await p.waitForSelector('#panel article');
 await click('Ver contenido');await p.click('#closeDialog');
 await click('Usuarios');await p.fill('#filterUsers','bob');await p.waitForTimeout(500);
 await click('Añadir nota interna');await submit();await p.waitForTimeout(400);
 await click('Historial');await p.waitForSelector('#panel article');
 for(let width of [320,375,500,1100]){
  await p.setViewportSize({width,height:800});
  for(let tab of ['Usuarios','Historial','Ocultos y papelera']){
   await click(tab);await p.waitForTimeout(100);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab+' '+width)
  }
 }
 await p.goto('http://127.0.0.1:8899/foro.html#hilo-'+'a'.repeat(20)+'/'+'b'.repeat(20));
 await p.waitForSelector('.post-card');await p.click('.post-card summary');await click('Ocultar');await submit();
 await click('Ocultos y papelera');await click('Restaurar');await submit();
 await p.waitForFunction(()=>document.querySelector('#panel').textContent.includes('No hay resultados'));
 await click('Ver como vecino');await p.waitForSelector('[data-topic]');assert.equal(errors.length,0);
 await p.click('#openCompose');await p.fill('#newTitle','Excursión');await p.fill('#newBody','Nueva ruta');await p.click('#selectAllNucleos');await p.click('#publishThread');await p.waitForSelector('.thread-original');
 assert.match(await p.innerText('.thread-original'),/Excursión/);
 await p.click('#backList');await p.fill('#search','excursion');await p.waitForSelector('[data-topic]');assert.equal(await p.locator('[data-topic]').count(),1);
 assert.equal(errors.length,0);console.log('UI PASS')
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
