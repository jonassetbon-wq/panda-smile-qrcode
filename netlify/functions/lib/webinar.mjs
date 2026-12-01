// Webinaire « Prolonger la rééducation myofonctionnelle à la maison » (Dr Olivier Setbon).
// Les participants saisissent eux-mêmes prénom, nom et e-mail : plus de liste d'inscrits ici.
// Un questionnaire par webinaire : /w (webinaire 1), /w2, /w3. Une réponse par e-mail ET par webinaire.
const TITLE = "Prolonger la rééducation myofonctionnelle à la maison";
export const WEBINARS = [
  { id: "webi-1", n: 1, title: TITLE, date: "11/11/2026" },
  { id: "webi-2", n: 2, title: TITLE, date: "01/12/2026" }, // conférences de 13 h et 19 h, mêmes stats
  { id: "webi-3", n: 3, title: TITLE, date: "à venir" },
];
export const findWebinar = (id) => WEBINARS.find((w) => w.id === id);
export const WEBINAR = WEBINARS[0]; // valeur par défaut pour les pages ouvertes avant la v5.5

export const attendees = [];

export const findAttendee = (id) => attendees.find((a) => a.id === id);

export const CHOICES = {
  learned: ["Un peu", "Beaucoup", "Énormément"],
  length: ["Trop courte", "Parfaite", "Trop longue"],
  tryApp: ["Oui, dès maintenant", "Je veux d'abord en savoir plus", "Pas pour l'instant"],
  profession: ["Orthodontiste", "Orthophoniste", "Chirurgien-dentiste", "Kinésithérapeute maxillo-facial"],
  source: ["LinkedIn", "Instagram", "Facebook", "Un confrère", "E-mail ou newsletter", "Orthoplus", "Recherche Internet"],
};
