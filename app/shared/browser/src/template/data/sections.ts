import type { TemplateSection } from "shared-types";

function buildGroup(
  group: string,
  sections: Omit<TemplateSection, "id" | "group" | "order">[],
): TemplateSection[] {
  return sections.map((section, index) => ({
    ...section,
    group,
    order: index + 1,
    id: `${group}-${section.title.toLowerCase().replace(/\s+/g, "-")}`,
  }));
}

const SECTION_DESCRIPTIONS = {
  allergie:
    "Allergie o intolleranze note. Per ciascuna voce includere, se presenti: " +
    "- sostanza (farmaco, alimento, lattice, insetti, animali, polline, altro); " +
    "- tipo di reazione (es. orticaria, anafilassi, rash cutaneo, sintomi gastrointestinali); " +
    "- gravità (lieve / moderata / grave) e data o epoca se nota; " +
    "- eventuali note (es. conferma tramite test, IgE positive). " +
    "Formato: elenco puntato, una riga per allergene.",
  anamnesiFisiologica:
    "Abitudini e stile di vita, se presenti: " +
    "- alimentazione o dieta abituale; " +
    "- alvo; " +
    "- sonno; " +
    "- attività fisica (frequenza e intensità); " +
    "- fumo (specificare quantità o pack-year) e alcol (quantità/frequenza); " +
    "- uso di sostanze stupefacenti; " +
    "- contesto sociale o abitativo (vive solo, con familiari, con assistenza); " +
    "- professione e fattori di rischio lavorativi (posture, esposizioni, vibrazioni, sedentarietà). " +
    "Formato: elenco puntato conciso.",
  anamnesiPatologicaRemota:
    "Patologie pregresse e interventi. Per ogni condizione includere, se presenti: " +
    "- nome della patologia; " +
    "- data o epoca di diagnosi (se nota); " +
    "- storia clinica essenziale (decorso, trattamenti rilevanti, complicanze, esiti); " +
    "- interventi chirurgici o ricoveri correlati (con data/epoca se disponibile). " +
    "In fondo all’elenco aggiungere eventuali interventi o ricoveri non correlati alle patologie elencate. " +
    "Formato: elenco puntato ('- ').",
  anamnesiProssima:
    "Descrizione della storia recente dei sintomi riferiti dal paziente, se presenti. " +
    "Riporta: esordio (quando e come), andamento (durata, progressione), caratteristiche principali dei sintomi, " +
    "fattori scatenanti o peggiorativi, sintomi associati, provvedimenti già adottati e loro effetto. " +
    "Testo narrativo breve, centrato sugli eventi che hanno portato alla visita attuale.",
  anamnesiFamiliare:
    "Condizioni di salute dei familiari, se presenti e rilevanti per il caso clinico. " +
    "Indicare: grado di parentela (1°/2° grado), patologia o predisposizione ereditaria, " +
    "eventuale età d’esordio. " +
    "Formato: elenco puntato, una riga per familiare o patologia.",
  terapiaDomiciliare:
    "Farmaci o integratori assunti abitualmente, se presenti. Per ogni voce includere: " +
    "- principio attivo o nome commerciale; " +
    "- dosaggio; " +
    "- posologia (frequenza/orari); " +
    "- via di somministrazione; " +
    "- eventuali note (es. PRN, aderenza, data di inizio). " +
    "Trascrivi integralmente le terapie così come indicate dal medico, senza riassumere o alterare dosaggi o istruzioni. " +
    "Distingui esplicitamente se il trattamento è già in corso oppure è stato consigliato durante la visita, ad esempio usando etichette come 'In corso:' e 'Consigliata:'. " +
    "Formato: elenco puntato, una riga per farmaco.",
  esameObiettivo:
    "Rilievi dell’esame obiettivo, se presenti. " +
    "Includere quando disponibile: " +
    "- stato generale e cognitivo (vigile, orientato, collaborante); " +
    "- aspetto e habitus; " +
    "- parametri vitali (PA, FC, FR, SatO₂, temperatura); " +
    "- valutazione per apparati (cardiaco, respiratorio, addome, cute, neurologico, arti, cavo orale). " +
    "Riporta solo quanto osservato obiettivamente, evitando interpretazioni o conclusioni diagnostiche.",
  quesitoDiagnostico:
    "Motivo principale della visita o quesito clinico iniziale, se presente. " +
    "Espresso in forma breve (massimo 8 parole), chiara e neutra, senza risultati o diagnosi formulate. " +
    "Esempi: 'Dolore toracico acuto', 'Sospetta lombalgia', 'Controllo post-operatorio'.",
  conclusioni:
    "Sintesi e chiusura del referto. Può includere, se presenti: " +
    "- breve sintesi del quadro attuale, senza ripetere quanto già riportato nelle altre sezioni; " +
    "- problemi identificati o ipotesi diagnostiche principali; " +
    "- prescrizioni terapeutiche o strumentali; " +
    "- indicazioni per follow-up (tempi e modalità); " +
    "- raccomandazioni al paziente (stile di vita, segni d’allarme, quando rivalutare). " +
    "Formato: elenco puntato chiaro e conciso.",
} as const;

const ALL_SECTION_ITEMS: Omit<TemplateSection, "id" | "group" | "order">[] = [
  { title: "Allergie", description: SECTION_DESCRIPTIONS.allergie },
  {
    title: "Anamnesi fisiologica",
    description: SECTION_DESCRIPTIONS.anamnesiFisiologica,
  },
  {
    title: "Anamnesi patologica remota",
    description: SECTION_DESCRIPTIONS.anamnesiPatologicaRemota,
  },
  {
    title: "Anamnesi prossima",
    description: SECTION_DESCRIPTIONS.anamnesiProssima,
  },
  {
    title: "Anamnesi familiare",
    description: SECTION_DESCRIPTIONS.anamnesiFamiliare,
  },
  {
    title: "Terapia domiciliare",
    description: SECTION_DESCRIPTIONS.terapiaDomiciliare,
  },
  {
    title: "Esame obiettivo",
    description: SECTION_DESCRIPTIONS.esameObiettivo,
  },
  {
    title: "Quesito diagnostico",
    description: SECTION_DESCRIPTIONS.quesitoDiagnostico,
  },
  { title: "Conclusioni", description: SECTION_DESCRIPTIONS.conclusioni },
];

const DEMO_ANAMNESI_DESCRIPTION = [
  SECTION_DESCRIPTIONS.allergie,
  SECTION_DESCRIPTIONS.anamnesiFisiologica,
  SECTION_DESCRIPTIONS.anamnesiPatologicaRemota,
  SECTION_DESCRIPTIONS.anamnesiProssima,
  SECTION_DESCRIPTIONS.anamnesiFamiliare,
  SECTION_DESCRIPTIONS.terapiaDomiciliare,
].join("\n\n");

const DEMO_VALUTAZIONE_DESCRIPTION = [
  SECTION_DESCRIPTIONS.esameObiettivo,
  SECTION_DESCRIPTIONS.quesitoDiagnostico,
].join("\n\n");

export const DEMO_SECTIONS: TemplateSection[] = buildGroup("demo", [
  { title: "Anamnesi", description: DEMO_ANAMNESI_DESCRIPTION },
  { title: "Valutazione Odierna", description: DEMO_VALUTAZIONE_DESCRIPTION },
  { title: "Conclusioni", description: SECTION_DESCRIPTIONS.conclusioni },
]);

export const ALL_SECTIONS: TemplateSection[] = buildGroup(
  "all",
  ALL_SECTION_ITEMS,
);
