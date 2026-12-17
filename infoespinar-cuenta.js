// Autenticación compartida de InfoEspinar. Usa la aplicación Firebase predeterminada.
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
export const firebaseConfig = {
  apiKey: "AIzaSyBt_zuFyG2Qy3wgULzBzLeeiJLRVjh_zW8",
  authDomain: "infoespinar.firebaseapp.com",
  projectId: "infoespinar",
  storageBucket: "infoespinar.firebasestorage.app",
  messagingSenderId: "91201854915",
  appId: "1:91201854915:web:65ed686ccba66ee4d7f176"
};
export const appFirebase = getApps().some(app=>app.name==="[DEFAULT]") ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(appFirebase);
export const observeSession = callback => onAuthStateChanged(auth,callback);
export const endSession = () => signOut(auth);
export async function accountToken(expectedUid) {
  const account=auth.currentUser;
  if (!account || !account.emailVerified || (expectedUid && account.uid!==expectedUid)) throw Error("Sesión no disponible");
  const token=await account.getIdToken();
  if (auth.currentUser!==account) throw Error("La sesión ha cambiado");
  return token;
}
export function attachAccountBar() {
  const header=document.querySelector(".header, .ie-header, header");
  if (!header || document.querySelector("#ie-account-bar")) return;
  const bar=document.createElement("nav");
  bar.id="ie-account-bar";
  bar.setAttribute("aria-label","Cuenta InfoEspinar");
  Object.assign(bar.style,{display:"flex",alignItems:"center",justifyContent:"flex-end",flexWrap:"wrap",gap:"8px",padding:"7px 3%",font:"600 14px/1.5 system-ui",background:"var(--ie-surface,var(--card,var(--surface,#fff)))",color:"var(--ie-ink,var(--ink,#18392e))",borderBottom:"1px solid var(--ie-line,var(--line,#d5ddd8))"});
  const main=document.querySelector("main");
  if(main && !header.contains(main)) main.insertAdjacentElement("beforebegin",bar);
  else header.insertAdjacentElement("afterend",bar);
  const route=location.pathname.split("/").pop() || "index.html";
  const back=/^[a-z0-9-]+\.html$/i.test(route) ? "?volver="+encodeURIComponent(route) : "";
  function link(label,url) {
    const a=document.createElement("a");a.textContent=label;a.href=url;
    a.style.cssText="color:inherit;text-decoration:underline;text-underline-offset:3px;padding:4px 8px";
    return a;
  }
  bar.append(link("Acceder a InfoEspinar","foro.html"+back));
  observeSession(account=>{
    bar.replaceChildren();
    if (!account) {bar.append(link("Acceder a InfoEspinar","foro.html"+back));return;}
    bar.append(link(account.emailVerified?"Mi cuenta":"Verificar mi cuenta","foro.html"+back+"#mi-perfil"));
    if(account.emailVerified) bar.append(link("Mis anuncios","particulares.html#mis-anuncios"));
    const out=document.createElement("button");out.type="button";out.textContent="Cerrar sesión";
    out.style.cssText="font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:20px;padding:4px 10px;cursor:pointer";
    out.onclick=async()=>{out.disabled=true;try{await endSession()}catch{out.disabled=false;alert("No se pudo cerrar sesión. Inténtalo de nuevo.")}};
    bar.append(out);
  });
}
