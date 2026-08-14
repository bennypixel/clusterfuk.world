/**
 * Query expansion: everyday words to the document's vocabulary.
 *
 * The document is written in clinical language and visitors ask questions in
 * ordinary language. "What time of night do attacks happen" and "circadian
 * rhythmicity" share no words at all, so lexical search alone never connects
 * them. This bridges the gap without an embedding model — deterministically,
 * instantly, and for nothing.
 *
 * Expansion terms are added at reduced weight, so they widen the net without
 * overriding what the reader actually typed.
 *
 * Add pairs freely. The cost of a wrong entry is a slightly worse ranking, not a
 * wrong answer, because the model still only sees real passages.
 */

export const SYNONYMS: Record<string, string[]> = {
  // when attacks happen
  night: ['circadian', 'nocturnal', 'rhythmicity', 'sleep'],
  nighttime: ['circadian', 'nocturnal'],
  'time': ['circadian', 'timing'],
  clock: ['circadian', 'rhythmicity'],
  season: ['circannual', 'seasonality', 'equinox'],
  seasonal: ['circannual', 'seasonality'],
  wake: ['nocturnal', 'sleep', 'rem'],
  asleep: ['nocturnal', 'sleep', 'rem'],

  // severity and experience
  hurt: ['pain', 'intensity', 'severity'],
  painful: ['pain', 'intensity', 'severity'],
  worst: ['severity', 'intensity'],
  agony: ['pain', 'severity'],
  suicide: ['suicidality', 'suicidal', 'ideation'],
  depression: ['psychiatric', 'depressive', 'comorbidity'],
  anxiety: ['psychiatric', 'comorbidity'],

  // getting hold of things
  cost: ['reimbursement', 'subsidy', 'funding', 'price'],
  price: ['reimbursement', 'subsidy', 'cost'],
  free: ['reimbursement', 'subsidy', 'pbs', 'nhs'],
  buy: ['access', 'availability', 'supply'],
  get: ['access', 'availability'],
  afford: ['reimbursement', 'subsidy', 'cost'],
  prescription: ['prescribing', 'licensed', 'approval'],
  insurance: ['reimbursement', 'medicare', 'subsidy'],
  available: ['availability', 'access', 'approval'],

  // treatment vocabulary
  cure: ['remission', 'efficacy', 'response'],
  work: ['efficacy', 'effective', 'response'],
  works: ['efficacy', 'effective', 'response'],
  effective: ['efficacy', 'response'],
  stop: ['abortive', 'acute', 'terminate'],
  abort: ['abortive', 'acute'],
  prevent: ['preventive', 'prophylactic', 'prophylaxis'],
  prevention: ['preventive', 'prophylactic', 'prophylaxis'],
  'side': ['adverse', 'tolerability'],
  effects: ['adverse', 'tolerability'],
  dose: ['dosing', 'titration', 'mg'],
  dosage: ['dosing', 'titration'],
  safe: ['safety', 'adverse', 'contraindication'],
  risk: ['adverse', 'contraindication', 'safety'],
  danger: ['adverse', 'contraindication', 'safety'],
  surgery: ['surgical', 'operative', 'procedure'],
  implant: ['stimulation', 'stimulator', 'implanted'],
  device: ['neuromodulation', 'stimulation', 'stimulator'],
  drug: ['medication', 'pharmacological', 'agent'],
  medicine: ['medication', 'pharmacological', 'agent'],
  tablet: ['oral', 'medication'],
  injection: ['subcutaneous', 'injectable'],
  shot: ['subcutaneous', 'injection'],
  spray: ['intranasal', 'nasal'],
  mushrooms: ['psilocybin', 'psychedelic'],
  shrooms: ['psilocybin', 'psychedelic'],
  acid: ['lsd', 'psychedelic'],
  microdose: ['minidosing', 'subhallucinogenic', 'psychedelic'],
  weed: ['cannabis'],

  // the disease
  attack: ['attacks', 'bout', 'episode'],
  bout: ['cycle', 'attacks', 'episodic'],
  cycle: ['bout', 'episodic', 'remission'],
  remission: ['pain-free', 'episodic'],
  trigger: ['triggers', 'provocation', 'alcohol'],
  cause: ['pathophysiology', 'mechanism', 'aetiology'],
  causes: ['pathophysiology', 'mechanism', 'aetiology'],
  why: ['mechanism', 'pathophysiology'],
  genetic: ['genetics', 'gwas', 'heritability'],
  inherited: ['genetics', 'heritability', 'familial'],
  hereditary: ['genetics', 'heritability', 'familial'],
  brain: ['hypothalamus', 'hypothalamic', 'central'],
  eye: ['orbital', 'periorbital', 'lacrimation'],
  tears: ['lacrimation', 'autonomic'],
  'nose': ['nasal', 'rhinorrhoea', 'congestion'],
  droopy: ['ptosis', 'autonomic'],
  restless: ['restlessness', 'agitation'],
  common: ['prevalence', 'epidemiology', 'incidence'],
  rare: ['prevalence', 'epidemiology'],
  women: ['sex', 'female', 'ratio'],
  men: ['sex', 'male', 'ratio'],
  misdiagnosis: ['misdiagnosed', 'delay', 'diagnostic'],
  diagnosed: ['diagnosis', 'diagnostic', 'ichd'],

  // people and places
  doctor: ['neurologist', 'clinician', 'specialist'],
  gp: ['clinician', 'primary', 'referral'],
  hospital: ['emergency', 'clinic', 'specialist'],
  aussie: ['australia', 'australian'],
  oz: ['australia', 'australian'],
  america: ['usa', 'united', 'states'],
  american: ['usa', 'united', 'states'],
  britain: ['uk', 'nhs', 'united', 'kingdom'],
  british: ['uk', 'nhs'],
};

/** Common brand-to-generic pairs, both directions. */
export const BRANDS: Record<string, string[]> = {
  emgality: ['galcanezumab'],
  galcanezumab: ['emgality'],
  imigran: ['sumatriptan'],
  imitrex: ['sumatriptan'],
  gammacore: ['nvns', 'vagus'],
  pulsante: ['sphenopalatine', 'spg'],
  aimovig: ['erenumab'],
  ajovy: ['fremanezumab'],
  vyepti: ['eptinezumab'],
  topamax: ['topiramate'],
  isoptin: ['verapamil'],
  botox: ['botulinum'],
};

/**
 * Terms to add to a tokenised query. Returns only terms not already present, so
 * a reader who used the clinical word gets no dilution from the expansion.
 */
export function expansionTerms(queryTerms: string[]): string[] {
  const present = new Set(queryTerms);
  const added = new Set<string>();

  for (const term of queryTerms) {
    for (const extra of SYNONYMS[term] ?? []) if (!present.has(extra)) added.add(extra);
    for (const extra of BRANDS[term] ?? []) if (!present.has(extra)) added.add(extra);
  }

  return [...added];
}
