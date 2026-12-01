import { store, json, readToken, keyFor } from "./lib/common.mjs";
import { COUNTRY_CODES } from "./lib/countries.mjs";

// Pays d'un répondant au webinaire, choisi par l'administrateur dans la liste des inscrits.
// POST { webiId, t, country: "FR" }  (country vide = effacer)
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const tok = await readToken(req);
  if (!tok?.admin) return json({ error: "Accès réservé" }, 401);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  if (typeof b.webiId !== "string" || typeof b.t !== "string") return json({ error: "Requête invalide" }, 400);
  const country = String(b.country ?? "").toUpperCase();
  if (country && !COUNTRY_CODES.has(country)) return json({ error: "Pays inconnu" }, 400);
  const answers = store("webi");
  const key = keyFor(b.t, b.webiId);
  const rec = await answers.get(key, { type: "json" });
  if (!rec || rec.id !== b.webiId) return json({ error: "Réponse introuvable" }, 404);
  if (country) rec.country = country; else delete rec.country;
  await answers.setJSON(key, rec);
  return json({ ok: true, country });
};

export const config = { path: "/api/admin/webi-country" };
