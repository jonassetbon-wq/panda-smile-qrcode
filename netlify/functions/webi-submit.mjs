import { store, json, newId, keyFor } from "./lib/common.mjs";
import { CHOICES, WEBINAR, findWebinar } from "./lib/webinar.mjs";
import { COUNTRY_CODES } from "./lib/countries.mjs";

const clean = (v, n = 200) => String(v ?? "").trim().slice(0, n);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Index par webinaire : le webinaire 1 garde l'ancienne clé sans préfixe, les suivants ont la leur.
const emailKey = (email, w) => `${w === "webi-1" ? "" : w + "_"}e_${email.replace(/[^\w@.+-]/g, "_")}`;

// Code postal → commune, département, coordonnées (Base Adresse Nationale, gratuite).
async function geoPostcode(cp) {
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/search/?type=municipality&limit=1&q=${cp}`, { signal: AbortSignal.timeout(4000) });
    const f = (await r.json()).features?.[0];
    if (!f) return null;
    const [lon, lat] = f.geometry.coordinates;
    const p = f.properties;
    const [deptCode = "", deptName = "", region = ""] = (p.context || "").split(",").map((s) => s.trim());
    return { lat, lon, label: `${cp} ${p.city}`, city: p.city, postcode: cp, deptCode, deptName, region };
  } catch {
    return null;
  }
}

/*
  POST /api/webi/submit
  - { action: "status", email }          → cette adresse a-t-elle déjà répondu ?
  - { action: "answer", prenom, nom, email, ... } → enregistre les réponses (une seule réponse par e-mail, la dernière compte)
  - { action: "referral", ref, id, ... }  → ajoute la recommandation d'un confrère à une réponse
*/
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const answers = store("webi"), idx = store("webiidx");
  const webinar = (findWebinar(b.webinar) || WEBINAR).id;

  if (b.action === "status") {
    const email = clean(b.email, 150).toLowerCase();
    if (!EMAIL.test(email)) return json({ answered: false });
    return json({ answered: !!(await idx.get(emailKey(email, webinar))) });
  }

  if (b.action === "referral") {
    if (typeof b.ref !== "string" || typeof b.id !== "string") return json({ error: "Requête invalide" }, 400);
    const rec = await answers.get(b.ref, { type: "json" });
    if (!rec || rec.id !== b.id) return json({ error: "Réponse introuvable" }, 404);
    const email = clean(b.email, 150).toLowerCase();
    if (!EMAIL.test(email)) return json({ error: "E-mail invalide", fields: ["email"] }, 400);
    rec.referral = { prenom: clean(b.prenom, 80), email, profession: clean(b.profession, 60), t: new Date().toISOString() };
    await answers.setJSON(b.ref, rec);
    return json({ ok: true });
  }

  if (b.action !== "answer") return json({ error: "Requête invalide" }, 400);

  // Le participant saisit lui-même son prénom, son nom et son e-mail.
  const prenom = clean(b.prenom, 60), nom = clean(b.nom, 80), email = clean(b.email, 150).toLowerCase();
  const name = clean(prenom && nom ? `${prenom} ${nom}` : b.name, 120);
  if (!name || !EMAIL.test(email)) return json({ error: "Prénom, nom et e-mail requis", fields: ["prenom", "nom", "email"] }, 400);
  const person = { attendee: "", name, prenom, nom, email, listed: false };

  const rating = Number(b.rating);
  const pick = (v, list) => (list.includes(v) ? v : "");
  const other = (v, list, n = 80) => (list.includes(v) ? { v, other: "" } : clean(v, n) ? { v: "Autre", other: clean(v, n) } : { v: "", other: "" });
  const prof = other(b.profession, CHOICES.profession);
  const src = other(b.source, CHOICES.source);
  const cp = clean(b.postcode, 5);
  // Pays (code ISO, ex. FR). Le code postal n'est demandé que pour la France.
  const pays = clean(b.pays, 2).toUpperCase();
  const france = !pays || pays === "FR";

  const missing = [];
  if (!(rating >= 1 && rating <= 5)) missing.push("rating");
  if (!pick(b.learned, CHOICES.learned)) missing.push("learned");
  if (!pick(b.tryApp, CHOICES.tryApp)) missing.push("tryApp");
  if (!prof.v) missing.push("profession");
  if (!src.v) missing.push("source");
  if (pays && !COUNTRY_CODES.has(pays)) missing.push("pays");
  if (france && !/^\d{5}$/.test(cp)) missing.push("postcode");
  if (missing.length) return json({ error: "Champs manquants", fields: missing }, 400);

  const t = new Date().toISOString();
  const id = newId();
  const rec = {
    id, t, webinar, ...person,
    rating: Math.round(rating),
    learned: b.learned,
    length: pick(b.length, CHOICES.length),
    tryApp: b.tryApp,
    profession: prof.v === "Autre" ? prof.other : prof.v,
    professionOther: prof.v === "Autre",
    source: src.v, sourceOther: src.other,
    pays,
    postcode: france ? cp : "",
    topic: clean(b.topic, 400),
    message: clean(b.message, 600),
    geo: france ? await geoPostcode(cp) : null,
    durationSec: Number.isFinite(Date.parse(b.startedAt)) ? Math.max(0, Math.round((Date.now() - Date.parse(b.startedAt)) / 1000)) : null,
  };

  // Une seule réponse par e-mail : la nouvelle remplace l'ancienne (on garde sa recommandation éventuelle).
  const idxKey = emailKey(email, webinar);
  const old = await idx.get(idxKey);
  if (old) {
    const prev = await answers.get(old, { type: "json" });
    if (prev?.referral) rec.referral = prev.referral;
    await answers.delete(old);
  }
  const key = keyFor(t, id);
  await answers.setJSON(key, rec);
  await idx.set(idxKey, key);
  return json({ ok: true, id, ref: key });
};

export const config = { path: "/api/webi/submit" };
