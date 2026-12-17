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
  const route=location.pathname.split("/").pop() || "index.html";
  const accountPages=new Set(["index.html","particulares.html","actividades.html","cocoche.html","empleo.html"]);
  if (!accountPages.has(route)) return;
  const header=document.querySelector(".header, .ie-header, header");
  if (!header || document.querySelector("#ie-account-bar")) return;
  const bar=document.createElement("nav");
  bar.id="ie-account-bar";
  bar.setAttribute("aria-label","Cuenta InfoEspinar");
  const link=document.createElement("a");
  link.textContent="Mi cuenta";
  link.href="cuenta.html";
  bar.append(link);
  const main=document.querySelector("main");
  if(main && !header.contains(main)) main.insertAdjacentElement("beforebegin",bar);
  else header.insertAdjacentElement("afterend",bar);
}
