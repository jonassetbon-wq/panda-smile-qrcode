import { store, json, readToken, keyFor } from "./lib/common.mjs";

// Suppression manuelle (réservée à l'administrateur) : un inscrit, ou remise à zéro complète.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const tok = await readToken(req);
  if (!tok?.admin) return json({ error: "Accès réservé" }, 401);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  if (b.reset === true && b.cat === "webi" && /^webi-\d$/.test(b.webinar || "")) {
    // Webinaire : on n'efface que le webinaire choisi (réponses, index e-mail, statistiques de la page).
    let n = 0;
    const answers = store("webi"), idx = store("webiidx"), ev = store("webievents");
    const gone = new Set();
    for (const x of (await answers.list()).blobs) {
      const r = await answers.get(x.key, { type: "json" });
      if ((r?.webinar || "webi-1") === b.webinar) { await answers.delete(x.key); gone.add(x.key); n++; }
    }
    for (const x of (await idx.list()).blobs) { if (gone.has(await idx.get(x.key))) { await idx.delete(x.key); n++; } }
    for (const x of (await ev.list()).blobs) {
      const e = await ev.get(x.key, { type: "json" });
      if ((e?.w || "webi-1") === b.webinar) { await ev.delete(x.key); n++; }
    }
    return json({ ok: true, deleted: n });
  }

  if (b.reset === true) {
    // Remise à zéro de la catégorie affichée : journée de l'orthodontie (par défaut) ou webinaire.
    let n = 0;
    const names = b.cat === "webi" ? ["webi", "webiidx", "webievents"] : b.cat === "noel" ? (b.game === "a" ? ["noela", "noelaidx", "noelaevents", "noelastate"] : ["noel", "noelidx", "noelevents", "noelstate"]) : b.cat === "galette" ? ["galette", "galetteidx", "galetteevents"] : ["leads", "leadidx", "scans", "seen", "events"];
    for (const name of names) {
      const s = store(name);
      const { blobs } = await s.list();
      for (const x of blobs) { await s.delete(x.key); n++; }
    }
    return json({ ok: true, deleted: n });
  }

  if (typeof b.id === "string" && typeof b.t === "string") {
    const leads = store("leads"), idx = store("leadidx");
    const key = keyFor(b.t, b.id);
    const rec = await leads.get(key, { type: "json" });
    if (!rec || rec.id !== b.id) return json({ error: "Inscrit introuvable" }, 404);
    await leads.delete(key);
    const { blobs } = await idx.list();
    for (const x of blobs) { if ((await idx.get(x.key)) === key) await idx.delete(x.key); }
    return json({ ok: true });
  }
  if (typeof b.webiId === "string" && typeof b.t === "string") {
    const answers = store("webi"), idx = store("webiidx");
    const key = keyFor(b.t, b.webiId);
    const rec = await answers.get(key, { type: "json" });
    if (!rec || rec.id !== b.webiId) return json({ error: "Réponse introuvable" }, 404);
    await answers.delete(key);
    const { blobs } = await idx.list();
    for (const x of blobs) { if ((await idx.get(x.key)) === key) await idx.delete(x.key); }
    return json({ ok: true });
  }
  if (typeof b.noelId === "string" && typeof b.t === "string") {
    const parts = store(b.game === "a" ? "noela" : "noel"), idx = store(b.game === "a" ? "noelaidx" : "noelidx");
    const key = keyFor(b.t, b.noelId);
    const rec = await parts.get(key, { type: "json" });
    if (!rec || rec.id !== b.noelId) return json({ error: "Participation introuvable" }, 404);
    await parts.delete(key);
    const { blobs } = await idx.list();
    for (const x of blobs) { if ((await idx.get(x.key)) === key) await idx.delete(x.key); }
    return json({ ok: true });
  }
  if (typeof b.galetteId === "string" && typeof b.t === "string") {
    const regs = store("galette"), idx = store("galetteidx");
    const key = keyFor(b.t, b.galetteId);
    const rec = await regs.get(key, { type: "json" });
    if (!rec || rec.id !== b.galetteId) return json({ error: "Inscription introuvable" }, 404);
    await regs.delete(key);
    const { blobs } = await idx.list();
    for (const x of blobs) { if ((await idx.get(x.key)) === key) await idx.delete(x.key); }
    return json({ ok: true });
  }
  return json({ error: "Requête invalide" }, 400);
};

export const config = { path: "/api/admin/delete" };
