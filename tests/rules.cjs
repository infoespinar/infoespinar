const {initializeTestEnvironment,assertFails:deny,assertSucceeds:ok}=require('@firebase/rules-unit-testing');
const {collection,doc,getDoc,setDoc,writeBatch,updateDoc,serverTimestamp:stamp,deleteDoc,Timestamp}=require('firebase/firestore');
(async()=>{
const env=await initializeTestEnvironment({projectId:'demo-foro',firestore:{host:'127.0.0.1',port:8899,rules:require('fs').readFileSync('firestore.rules','utf8')}});
try{
await env.clearFirestore();
const db=u=>env.authenticatedContext(u,{email_verified:true}).firestore();
const a=db('ana'),b=db('bob'),m=db('mod'),guest=env.unauthenticatedContext().firestore();
await env.withSecurityRulesDisabled(async c=>{let f=c.firestore();for(let uid of ['ana','bob','mod','admin']){
await setDoc(doc(f,'users',uid),{role:['mod','admin'].includes(uid)?uid:'user',username:uid,usernameLower:uid,name:''});
await setDoc(doc(f,'usernames',uid),{uid,username:uid})}});
const t='a'.repeat(20),p='b'.repeat(20),path='threads/'+t;
function post(f,uid,tid,pid='',body='Hola'){
 let batch=writeBatch(f),data={authorId:uid,authorName:uid,createdAt:stamp(),body};
 batch.set(doc(f,'limits',uid),{tid,pid,body,at:stamp()});
 if(!pid){
 batch.set(doc(f,'used',tid),{at:stamp()});
 batch.set(doc(f,'threads',tid),{...data,title:'Tema',nucleos:['espinar'],nucleo:'espinar',categoria:'general',activeAt:stamp()});
 }else{
 batch.set(doc(f,'threads',tid,'posts',pid),data);batch.update(doc(f,'threads',tid),{activeAt:stamp()})}
 return batch.commit()
}
await ok(post(a,'ana',t));await deny(post(a,'ana','z'.repeat(20)));
await deny(updateDoc(doc(a,path),{pin:true}));
await ok(updateDoc(doc(m,path),{closed:true,pin:true}));await deny(post(b,'bob',t,p));
await ok(updateDoc(doc(m,path),{closed:false}));
const ban={until:Timestamp.fromMillis(Date.now()+86400000)};
await deny(updateDoc(doc(m,'users/admin'),ban));await deny(updateDoc(doc(m,'users/mod'),ban));await deny(updateDoc(doc(b,'users/bob'),{role:'mod'}));
await ok(updateDoc(doc(m,'users/bob'),ban));await deny(post(b,'bob',t,p));
await ok(updateDoc(doc(m,'users/bob'),{until:Timestamp.fromMillis(0)}));await ok(post(b,'bob',t,p));
let v=doc(m,'vault',t),topic=doc(m,path),item=(await getDoc(topic)).data();
let batch=writeBatch(m);batch.set(v,{item});batch.delete(topic);await ok(batch.commit());
await deny(getDoc(doc(guest,'vault',t)));await deny(getDoc(doc(a,'history/test')));await deny(getDoc(doc(a,path+'/posts/'+p)));
batch=writeBatch(m);batch.delete(v);batch.set(topic,item);await ok(batch.commit());
await ok(getDoc(doc(guest,path+'/posts/'+p)));
console.log('PASS');
}finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exit(1)});
