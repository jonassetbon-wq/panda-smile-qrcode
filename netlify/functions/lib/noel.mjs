// Jeux concours de Noël 2026 : deux jeux identiques, un par cabinet.
//  - Noël M (Melun)   : « Combien pèse le nounours ? »      page /noel    (le jeu d'origine, données inchangées)
//  - Noël A (Auxerre) : « Combien pèse l'hippopotame ? »   page /noel-a
import { store } from "./common.mjs";

const COMMON = {
  min: 100, max: 3000, step: 100,
};
export const GAMES = {
  m: {
    ...COMMON, key: "m", id: "noel-2026",
    closesAt: "2026-12-31T23:00:00.000Z", // fin : 31/12/2026 à minuit, heure de Paris city: "Melun", path: "/noel",
    title: "Combien pèse le nounours ?",
    prizes: { casque: "le casque JBL Tune 680NC", peluche: "le nounours lui-même" },
    plush: "le nounours",
    cabinet: "Cabinet d'orthodontie du Dr Helena Sebag Setbon et du Dr Olivier Setbon",
    stores: { parts: "noel", idx: "noelidx", events: "noelevents", state: "noelstate" },
  },
  a: {
    ...COMMON, key: "a", id: "noel-a-2026",
    closesAt: "2027-02-10T23:00:00.000Z", // fin : 10/02/2027 à minuit, heure de Paris (demande du 04/12/2026) city: "Auxerre", path: "/noel-a",
    title: "Combien pèse l'hippopotame ?",
    prizes: { casque: "le casque JBL", peluche: "l'hippopotame lui-même" },
    plush: "l'hippopotame",
    cabinet: "Cabinet d'orthodontie d'Auxerre (Dr Mathieu Oules, Dr Olivier Vinuesa, Dr Olivier Setbon)",
    stores: { parts: "noela", idx: "noelaidx", events: "noelaevents", state: "noelastate" },
  },
};
// Jeu demandé par la page ou l'admin : "a" = Auxerre ; tout le reste (ou rien) = Melun, comme avant.
export const gameOf = (k) => (k === "a" ? GAMES.a : GAMES.m);
export const NOEL = GAMES.m; // compatibilité

export const WEIGHTS = [];
for (let g = COMMON.min; g <= COMMON.max; g += COMMON.step) WEIGHTS.push(g);

export const fmtWeight = (g) => (g < 1000 ? `${g} g` : `${(g / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 3 })} kg`);
export const normPhone = (tel) => String(tel || "").replace(/\D/g, "").replace(/^0033/, "0").replace(/^33(?=\d{9}$)/, "0");
export const isOpen = (game = GAMES.m, now = Date.now()) => now < Date.parse(game.closesAt);
export const idxKeys = (email, phone) => [`e_${email}`, phone.length >= 9 ? `t_${phone}` : null].filter(Boolean).map((k) => k.replace(/[^\w@.+-]/g, "_"));

/* État d'un jeu : poids réel, gagnants choisis par le cabinet, historique. */
export async function readState(game = GAMES.m) {
  return (await store(game.stores.state).get("state", { type: "json" })) || { realWeight: null, casque: null, peluche: null, history: [] };
}
