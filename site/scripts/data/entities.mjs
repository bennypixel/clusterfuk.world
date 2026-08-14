/**
 * The knowledge-graph vocabulary.
 *
 * Entities are curated rather than extracted by a model, for two reasons: the
 * graph has to rebuild identically every month (an LLM pass would make the map
 * shift under the reader's feet even when the document had not changed), and a
 * medical reference should not have machine-guessed relationships presented as
 * fact.
 *
 * Where each entity actually appears — and therefore how large it is in the
 * graph and what it links to — is measured from the document at build time. So
 * this file says what to look for, and the document says what is true about it.
 *
 * Adding an entity: give it a stable `id`, a display `label`, a `type`, and
 * `match` patterns. Acronyms shorter than five characters are matched
 * case-sensitively to avoid false hits.
 */

export const ENTITY_TYPES = {
  treatment: { label: 'Treatment', colour: '#3fb0c4' },
  mechanism: { label: 'Mechanism / target', colour: '#a679d6' },
  trial: { label: 'Trial', colour: '#e0913f' },
  phenotype: { label: 'Form of the disease', colour: '#d1566f' },
  condition: { label: 'Related condition', colour: '#c98aa0' },
  organisation: { label: 'Organisation', colour: '#5b8fd6' },
  jurisdiction: { label: 'Jurisdiction', colour: '#6bbf7a' },
  person: { label: 'Person', colour: '#9aa4b2' },
};

const e = (id, label, type, match, note) => ({ id, label, type, match, note });

export const ENTITIES = [
  /* ------------------------------------------------------------- treatments */
  e('oxygen', 'High-flow oxygen', 'treatment', ['high-flow oxygen', 'oxygen therapy', /\boxygen\b/i]),
  e('sumatriptan', 'Sumatriptan', 'treatment', [/\bsumatriptan\b/i, 'Imigran', 'Imitrex']),
  e('zolmitriptan', 'Zolmitriptan', 'treatment', [/\bzolmitriptan\b/i]),
  e('lidocaine', 'Intranasal lidocaine', 'treatment', [/\blidocaine\b/i, /\blignocaine\b/i]),
  e('ergotamine', 'Ergotamine & DHE', 'treatment', [/\bergotamine\b/i, /\bdihydroergotamine\b/i, 'DHE']),
  e('octreotide', 'Octreotide', 'treatment', [/\boctreotide\b/i]),
  e('corticosteroids', 'Corticosteroids', 'treatment', [/\bcorticosteroids?\b/i, /\bprednisone\b/i, /\bprednisolone\b/i]),
  e('gon-block', 'GON / occipital steroid injection', 'treatment', ['greater occipital nerve', 'suboccipital steroid', 'GON block', 'GON injection']),
  e('verapamil', 'Verapamil', 'treatment', [/\bverapamil\b/i]),
  e('lithium', 'Lithium', 'treatment', [/\blithium\b/i]),
  e('topiramate', 'Topiramate', 'treatment', [/\btopiramate\b/i]),
  e('melatonin', 'Melatonin', 'treatment', [/\bmelatonin\b/i]),
  e('warfarin', 'Warfarin', 'treatment', [/\bwarfarin\b/i, /\banticoagulation\b/i]),
  e('civamide', 'Civamide / capsaicin', 'treatment', [/\bcivamide\b/i, /\bcapsaicin\b/i]),
  e('valproate', 'Sodium valproate', 'treatment', [/\bvalproate\b/i, /\bdivalproex\b/i]),
  e('gabapentin', 'Gabapentin', 'treatment', [/\bgabapentin\b/i]),
  e('baclofen', 'Baclofen', 'treatment', [/\bbaclofen\b/i]),
  e('clonidine', 'Clonidine', 'treatment', [/\bclonidine\b/i]),
  e('pizotifen', 'Pizotifen', 'treatment', [/\bpizotifen\b/i]),
  e('botox', 'Botulinum toxin', 'treatment', [/\bbotulinum\b/i, /\bbotox\b/i]),
  e('galcanezumab', 'Galcanezumab (Emgality)', 'treatment', [/\bgalcanezumab\b/i, /\bEmgality\b/i]),
  e('fremanezumab', 'Fremanezumab', 'treatment', [/\bfremanezumab\b/i]),
  e('eptinezumab', 'Eptinezumab', 'treatment', [/\beptinezumab\b/i]),
  e('erenumab', 'Erenumab', 'treatment', [/\berenumab\b/i]),
  e('nvns', 'nVNS / gammaCore', 'treatment', ['non-invasive vagus', /\bnVNS\b/, /\bgammaCore\b/i, 'vagus nerve stimulation']),
  e('spg-stim', 'SPG stimulation', 'treatment', ['sphenopalatine ganglion stim', 'SPG stimulation', /\bPulsante\b/i]),
  e('ons', 'Occipital nerve stimulation', 'treatment', ['occipital nerve stimulation', /\bONS\b/]),
  e('dbs', 'Deep brain stimulation', 'treatment', ['deep brain stimulation', /\bDBS\b/]),
  e('gamma-knife', 'Gamma knife radiosurgery', 'treatment', ['gamma knife']),
  e('mvd', 'Microvascular decompression', 'treatment', ['microvascular decompression', /\bMVD\b/]),
  e('rhizotomy', 'Trigeminal section / rhizotomy', 'treatment', [/\brhizotomy\b/i, 'gangliorhizolysis', 'trigeminal nerve section']),
  e('psilocybin', 'Psilocybin', 'treatment', [/\bpsilocybin\b/i]),
  e('lsd', 'LSD', 'treatment', [/\bLSD\b/, 'lysergic acid']),
  e('bol-148', 'BOL-148', 'treatment', [/\bBOL-148\b/i]),
  e('vitamin-d3', 'Vitamin D3 (Batch protocol)', 'treatment', ['vitamin D3', 'Batch protocol', 'vitamin D regimen']),
  e('kudzu', 'Kudzu', 'treatment', [/\bkudzu\b/i]),
  e('energy-drinks', 'Energy drinks / caffeine', 'treatment', ['energy drink', /\bcaffeine\b/i]),
  e('candesartan', 'Candesartan', 'treatment', [/\bcandesartan\b/i]),
  e('zavegepant', 'Zavegepant', 'treatment', [/\bzavegepant\b/i]),
  e('oxybate', 'Sodium oxybate', 'treatment', [/\boxybate\b/i]),
  e('ketamine', 'Ketamine', 'treatment', [/\bketamine\b/i]),

  /* -------------------------------------------------------------- mechanism */
  e('hypothalamus', 'Hypothalamus', 'mechanism', [/\bhypothalam\w*/i]),
  e('tar', 'Trigeminal-autonomic reflex', 'mechanism', ['trigeminal-autonomic reflex', 'trigeminal autonomic reflex', 'trigeminovascular']),
  e('cgrp', 'CGRP', 'mechanism', [/\bCGRP\b/, 'calcitonin gene-related peptide']),
  e('pacap', 'PACAP', 'mechanism', [/\bPACAP\b/, 'pituitary adenylate cyclase']),
  e('orexin', 'Orexin / hypocretin', 'mechanism', [/\borexin\b/i, /\bhypocretin\b/i]),
  e('circadian', 'Circadian & circannual rhythm', 'mechanism', [/\bcircadian\b/i, /\bcircannual\b/i, 'clock gene', 'chronobiolog']),
  e('genetics', 'Genetics / GWAS', 'mechanism', [/\bGWAS\b/, 'genome-wide association', 'SNP heritability']),
  e('inflammation', 'Inflammation & cytokines', 'mechanism', [/\bcytokine\w*/i, /\binflammasome\b/i, 'pro-inflammatory']),
  e('vascular-theory', 'Vascular theories (superseded)', 'mechanism', ['vascular theor', 'histaminic cephalgia', 'histamine hypothesis']),

  /* ---------------------------------------------------------------- trials */
  e('cgal', 'CGAL (galcanezumab, episodic)', 'trial', [/\bCGAL\b/]),
  e('act1', 'ACT1', 'trial', [/\bACT1\b/]),
  e('act2', 'ACT2', 'trial', [/\bACT2\b/]),
  e('preva', 'PREVA', 'trial', [/\bPREVA\b/]),
  e('pathway-ch1', 'Pathway CH-1', 'trial', ['Pathway CH-1']),
  e('pathway-ch2', 'Pathway CH-2', 'trial', ['Pathway CH-2']),
  e('icon', 'ICON', 'trial', [/\bICON\b/, 'L-ICON']),
  e('alleviate', 'ALLEVIATE', 'trial', [/\bALLEVIATE\b/]),
  e('chronicle', 'CHRONICLE', 'trial', [/\bCHRONICLE\b/]),
  e('cherub01', 'CHERUB01', 'trial', [/\bCHERUB01\b/i]),
  e('chit', 'CHIT (LSD minidosing)', 'trial', [/\bCHIT\b/]),
  e('suncet', 'SUNCET (oxybate)', 'trial', [/\bSUNCET\b/]),
  e('candclus2', 'CandClus2', 'trial', [/\bCandClus2\b/i]),
  e('peace', 'PEACE (psilocybin, Australia)', 'trial', [/\bPEACE\b/]),
  e('ketalgia', 'KETALGIA', 'trial', [/\bKETALGIA\b/i]),
  e('basic-trial', 'BASIC (botulinum, SPG)', 'trial', [/\bBASIC\b/]),

  /* ------------------------------------------------------------- phenotypes */
  e('episodic', 'Episodic cluster headache', 'phenotype', ['episodic cluster', 'episodic CH', /\bECH\b/]),
  e('chronic', 'Chronic cluster headache', 'phenotype', ['chronic cluster', 'chronic CH', /\bCCH\b/]),
  e('refractory', 'Refractory chronic CH', 'phenotype', ['refractory chronic', 'refractory CH']),

  /* ------------------------------------------------------------- conditions */
  e('tacs', 'Trigeminal autonomic cephalalgias', 'condition', ['trigeminal autonomic cephalalgia', /\bTACs?\b/]),
  e('sunct', 'SUNCT / SUNA', 'condition', [/\bSUNCT\b/, /\bSUNA\b/]),
  e('paroxysmal-hemicrania', 'Paroxysmal hemicrania', 'condition', ['paroxysmal hemicrania']),
  e('hemicrania-continua', 'Hemicrania continua', 'condition', ['hemicrania continua']),
  e('migraine', 'Migraine', 'condition', [/\bmigraine\b/i]),
  e('trigeminal-neuralgia', 'Trigeminal neuralgia', 'condition', ['trigeminal neuralgia']),
  e('osa', 'Obstructive sleep apnoea', 'condition', ['sleep apnoea', 'sleep apnea', /\bOSA\b/]),
  e('suicidality', 'Suicidality', 'condition', [/\bsuicid\w*/i]),

  /* ---------------------------------------------------------- organisations */
  e('clusterbusters', 'Clusterbusters', 'organisation', [/\bClusterbusters\b/i]),
  // A trailing \b after ")" never matches, so this one needs an explicit regex.
  e('ouch-uk', 'OUCH (UK)', 'organisation', [/OUCH\s*\(UK\)/i, /\bOUCH\b/]),
  e('ihs', 'IHS / ICHD-3', 'organisation', [/\bICHD-3\b/, 'International Headache Society']),
  e('ean', 'European Academy of Neurology', 'organisation', [/\bEAN\b/, 'European Academy of Neurology']),
  e('ahs', 'American Headache Society', 'organisation', [/\bAHS\b/, 'American Headache Society']),
  e('nice', 'NICE', 'organisation', [/\bNICE\b/]),
  e('tga', 'TGA', 'organisation', [/\bTGA\b/]),
  e('pbs', 'PBS', 'organisation', [/\bPBS\b/]),
  e('fda', 'FDA', 'organisation', [/\bFDA\b/]),
  e('ema', 'EMA', 'organisation', [/\bEMA\b/]),
  e('ati', 'Autonomic Technologies (ATI)', 'organisation', ['Autonomic Technologies', /\bATI\b/, /\bRealeve\b/i]),
  e('lilly', 'Eli Lilly', 'organisation', ['Eli Lilly', /\bLilly\b/]),
  e('lundbeck', 'Lundbeck', 'organisation', [/\bLundbeck\b/i]),
  e('ceruvia', 'Ceruvia Lifesciences', 'organisation', [/\bCeruvia\b/i]),
  e('mrff', 'MRFF', 'organisation', [/\bMRFF\b/]),

  /* ---------------------------------------------------------- jurisdictions */
  e('australia', 'Australia', 'jurisdiction', [/\bAustralia\w*/i, 'South Australia']),
  e('usa', 'United States', 'jurisdiction', ['United States', /\bUSA\b/, /\bU\.S\.\b/, 'Medicare']),
  e('uk', 'United Kingdom', 'jurisdiction', ['United Kingdom', /\bUK\b/, /\bNHS\b/]),
  e('germany', 'Germany', 'jurisdiction', [/\bGerman\w*/i]),
  e('japan', 'Japan', 'jurisdiction', [/\bJapan\w*/i]),
  e('denmark', 'Denmark', 'jurisdiction', [/\bDanish\b/i, /\bDenmark\b/i]),
  e('china', 'China', 'jurisdiction', [/\bChina\b/i, /\bChinese\b/i]),
  e('korea', 'South Korea', 'jurisdiction', [/\bKorean?\b/i]),
  e('taiwan', 'Taiwan', 'jurisdiction', [/\bTaiwan\w*/i]),

  /* --------------------------------------------------------------- people */
  e('harris', 'Wilfred Harris', 'person', ['Wilfred Harris', /\bHarris\b/]),
  e('horton', 'Bayard Horton', 'person', [/\bHorton\b/]),
  e('kunkle', 'Kunkle', 'person', [/\bKunkle\b/]),
  e('sjaastad', 'Ottar Sjaastad', 'person', [/\bSjaastad\b/]),
  e('goadsby', 'Peter Goadsby', 'person', [/\bGoadsby\b/]),
  // Arne May is deliberately absent: no pattern distinguishes the surname from
  // the modal verb and the month without producing constant false positives.
  e('leone', 'Massimo Leone', 'person', [/\bLeone\b/]),
  e('schindler', 'Emmanuelle Schindler', 'person', [/\bSchindler\b/]),
  e('sewell', 'R. Andrew Sewell', 'person', [/\bSewell\b/]),
  e('halpern', 'John Halpern', 'person', [/\bHalpern\b/]),
  e('wold', 'Bob Wold (Clusterbusters)', 'person', ['Bob Wold', /\bWold\b/]),
  e('batch', 'Pete Batch (D3 protocol)', 'person', [/\bBatch\b/]),
];

/**
 * The document's spine, stated explicitly.
 *
 * Co-occurrence alone produces a hairball in which "oxygen appears near
 * Australia" and "galcanezumab failed in chronic CH" look identical. These are
 * the relationships that carry the argument, so they are drawn as labelled,
 * directed edges. Everything else in the graph is measured co-occurrence.
 *
 * `claim` is what the edge asserts; it is shown on hover and should be
 * defensible from the section it points at.
 */
export const RELATIONS = [
  ['oxygen', 'episodic', 'effective in', 'Pivotal RCT: 78% relief at 15 minutes vs 20% on air.'],
  ['oxygen', 'chronic', 'workhorse for', 'No daily ceiling, which makes it structurally important where attacks are frequent.'],
  ['sumatriptan', 'episodic', 'effective in', '75% relief at 15 minutes, NNT 2.4, subcutaneous 6 mg.'],
  ['sumatriptan', 'chronic', 'dose-limited in', 'Capped at two injections daily — formally under-treats more than two attacks a day.'],
  ['galcanezumab', 'cgal', 'evidence from', 'The one positive CGRP monoclonal trial, episodic only.'],
  ['galcanezumab', 'episodic', 'marginal benefit in', 'Positive but modest; approved in the US, refused for CH in the EU.'],
  ['galcanezumab', 'chronic', 'failed in', 'The chronic-CH trial did not meet its endpoint.'],
  ['fremanezumab', 'chronic', 'failed in', 'Both trials terminated for futility.'],
  ['eptinezumab', 'chronic', 'failed in', 'ALLEVIATE and CHRONICLE.'],
  ['erenumab', 'chronic', 'failed in', 'CHERUB01.'],
  ['galcanezumab', 'cgrp', 'targets', 'CGRP monoclonal antibody.'],
  ['fremanezumab', 'cgrp', 'targets', 'CGRP monoclonal antibody.'],
  ['eptinezumab', 'cgrp', 'targets', 'CGRP monoclonal antibody.'],
  ['erenumab', 'cgrp', 'targets', 'CGRP receptor antibody.'],
  ['cgrp', 'chronic', 'contested in', 'Classically elevated in CH, but a well-powered 2024 Danish study found it lower than controls.'],
  ['verapamil', 'episodic', 'first-line for', 'First-line prevention on a thin, 26-year-old randomised base.'],
  ['verapamil', 'suicidality', 'monitoring gap', 'Real arrhythmia risk; 41% of one 217-patient series had never had an ECG.'],
  ['gon-block', 'episodic', 'strongest bridge for', 'Two positive RCTs; the only Level A preventive in the AHS 2016 guideline.'],
  ['nvns', 'episodic', 'effective in', 'ACT2 showed benefit in episodic CH.'],
  ['nvns', 'chronic', 'failed acutely in', 'ACT1 and ACT2 both failed to show acute benefit in chronic CH.'],
  ['nvns', 'preva', 'evidence from', 'The one positive preventive trial in chronic CH.'],
  ['spg-stim', 'pathway-ch1', 'evidence from', 'The pivotal European trial.'],
  ['spg-stim', 'ati', 'stranded by', 'Manufacturer collapse left 700+ implanted patients without support.'],
  ['spg-stim', 'refractory', 'best evidence in', 'Best-evidenced device for refractory chronic CH — and commercially unavailable.'],
  ['ons', 'icon', 'evidence from', 'Phase 3 dose-controlled trial could not show the electricity was the active ingredient.'],
  ['ons', 'refractory', 'obtainable but unproven in', 'Two controlled designs failed to isolate a stimulation effect.'],
  ['dbs', 'hypothalamus', 'targets', 'Posterior hypothalamic stimulation.'],
  ['dbs', 'refractory', 'last resort in', 'Carries a documented death in the series literature.'],
  ['hypothalamus', 'circadian', 'governs', 'The structure that gave the circadian phenotype its mechanistic story.'],
  ['hypothalamus', 'tar', 'crossroads with', 'Current model treats the hypothalamus as a node in a wider network, not a sole generator.'],
  ['psilocybin', 'clusterbusters', 'originated with', 'From a 1998 message-board report through Clusterbusters to controlled trials.'],
  ['psilocybin', 'peace', 'trialled in', 'MRFF-funded Australian pilot.'],
  ['lsd', 'chit', 'trialled in', 'LSD minidosing trial, recruiting.'],
  ['bol-148', 'ceruvia', 'developed by', 'Non-hallucinogenic LSD analogue, Phase 1/2 planned.'],
  ['vitamin-d3', 'clusterbusters', 'originated with', 'The community "Batch protocol"; its one formal RCT was terminated on recruitment failure.'],
  ['pacap', 'chronic', 'untested target in', 'Plasma PACAP-38 elevated 49.8% in chronic CH, with zero CH trials anywhere.'],
  ['orexin', 'circadian', 'proposed link', 'Never tested in CH at all.'],
  ['genetics', 'chronic', 'heritable in', '2023 GWAS: eight loci, SNP heritability 14.5%.'],
  ['oxygen', 'australia', 'poor access in', 'No PBS pathway for oxygen in cluster headache.'],
  ['oxygen', 'germany', 'best access in', 'Germany has the strongest formal oxygen position reviewed.'],
  ['oxygen', 'japan', 'reimbursed in', 'Formally licensed and reimbursed for CH.'],
  ['oxygen', 'uk', 'dedicated pathway in', 'A dedicated CH oxygen pathway exists.'],
  ['sumatriptan', 'australia', 'unsubsidised in', 'TGA-labelled specifically for CH, but not PBS-listed in injectable form.'],
  ['nvns', 'uk', 'positive HTA in', 'The only country with a positive health-technology assessment for gammaCore.'],
  ['galcanezumab', 'ema', 'refused by', 'Refused for cluster headache in the EU.'],
  ['chronic', 'episodic', 'distinct from', 'Increasingly looks biologically distinct — pro-inflammatory where episodic-in-bout looks anti-inflammatory.'],
  ['tacs', 'chronic', 'family containing', 'CH sits within the trigeminal autonomic cephalalgias.'],
  ['migraine', 'tacs', 'differential for', 'The most common misdiagnosis.'],
  ['trigeminal-neuralgia', 'tacs', 'differential for', 'A standard misdiagnosis alongside sinusitis and dental disease.'],
  ['harris', 'tacs', 'first defined', 'Recognised the condition as its own entity in 1926.'],
  ['horton', 'vascular-theory', 'proposed', 'Histaminic cephalgia — later abandoned as a general explanation.'],
  ['sjaastad', 'oxygen', 'birthed', 'The Cluster Club and the birth of oxygen therapy.'],
  ['kunkle', 'tacs', 'named', 'Coined "cluster headache" in 1952.'],
  ['clusterbusters', 'usa', 'based in', 'Founded 2002; drove the psychedelics research agenda.'],
  ['ouch-uk', 'uk', 'based in', 'Running registry and advocacy work on a budget of about £29,444 a year.'],
];
