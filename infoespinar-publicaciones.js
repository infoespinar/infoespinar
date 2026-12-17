// Vinculación de publicaciones a la cuenta de InfoEspinar.
// Publicar sin cuenta sigue funcionando con PIN. Solo se vincula con sesión
// verificada (idToken) o reclamando después con el PIN; escribir el email de
// otra persona nunca basta para apropiarse de su publicación.
import { observeSession, accountToken } from "./infoespinar-cuenta.js?v=20261217n";

let account = null;
let resolveReady;
const ready = new Promise(resolve => { resolveReady = resolve; });
observeSession(user => {
  account = user;
  resolveReady(user);
  window.dispatchEvent(new CustomEvent("ie-cuenta", { detail: { uid: user?.uid || "" } }));
});

export async function currentAccount() {
  await ready;
  return account;
}
export async function verifiedToken() {
  const user = await currentAccount();
  if (!user?.emailVerified) return "";
  try { return await accountToken(user.uid); } catch { return ""; }
}
export async function accountEmail() {
  const user = await currentAccount();
  return user?.emailVerified ? (user.email || "") : "";
}
async function post(url, params) {
  const token = await verifiedToken();
  if (!token) throw Error("AUTH");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, idToken: token })
  });
  return res.json();
}
export const mineIds = async url => {
  const data = await post(url, { action: "mine" });
  if (data.status !== "ok" || !Array.isArray(data.ids)) throw Error(data.status || "ERROR");
  return new Set(data.ids.map(String));
};
export const claimPublication = (url, id, pin) => post(url, { action: "claim", id, pin });
export const deleteOwnPublication = (url, id) => post(url, { action: "deleteAccount", id });
window.InfoEspinarPublicaciones = { currentAccount, verifiedToken, accountEmail, mineIds, claimPublication, deleteOwnPublication };
