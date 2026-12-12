import { MorphologyId, SpecimenDefinition } from '../types';

export const MYCORAL_ANSWERS = [
  'True Hyphae',
  'Pseudohyphae',
  'Septated Hyphae',
  'Aseptate Hyphae',
] as const;

export const SPORE_ANSWERS = [
  'Arthroconidia',
  'Phialoconidia',
  'Ascospores',
  'Basidiospores',
  'Sporangiospores',
  'Blastoconidia',
  'Chlamydoconidia',
  'Zygospore',
  'Tuberculate macroconidia',
  'Spherule',
] as const;

export const SPECIMEN_DEFS: SpecimenDefinition[] = [
  // Phase 1: Underwater Mycoral (4 morphologies)
  {
    id: 'true_hyphae',
    name: 'True Hyphae',
    kind: 'mycoral',
    habitat: 'reef',
    modelFile: 'assets/models/mycoral_true.glb',
    tintHex: '#f06e92',
    summary: 'Uniform, parallel-walled cylindrical filaments emerging straight without pinch points.',
    microHint: 'Look for smooth, parallel cell walls with no constrictions at junctions.',
    questions: [
      {
        prompt: 'Uniform, parallel-walled fungal filaments emerging from a germ tube without constrictions',
        answer: 'True Hyphae',
      },
    ],
  },
  {
    id: 'pseudohyphae',
    name: 'Pseudohyphae',
    kind: 'mycoral',
    habitat: 'reef',
    modelFile: 'assets/models/mycoral_pseudo.glb',
    tintHex: '#f59254',
    summary: 'Chains of elongated budding yeast cells pinched tightly at every junction like linked sausages.',
    microHint: 'Notice the pinched, sausage-link constrictions separating each elongated bud.',
    questions: [
      {
        prompt: 'Sausage-like chains of elongated budding cells pinched at junctions (seen in Candida)',
        answer: 'Pseudohyphae',
      },
    ],
  },
  {
    id: 'septated_hyphae',
    name: 'Septated Hyphae',
    kind: 'mycoral',
    habitat: 'reef',
    modelFile: 'assets/models/mycoral_septate.glb',
    tintHex: '#35d6c8',
    summary: 'Branching hyphae partitioned into cellular compartments by crisp cross-walls (septa) at ~45° angles.',
    microHint: 'Distinct glowing cross-walls (septa) segment each filament with acute 45° forks.',
    questions: [
      {
        prompt: 'Fungal filaments divided into neat compartments by cross-walls with 45° branching',
        answer: 'Septated Hyphae',
      },
    ],
  },
  {
    id: 'aseptate_hyphae',
    name: 'Aseptate Hyphae',
    kind: 'mycoral',
    habitat: 'reef',
    modelFile: 'assets/models/mycoral_aseptate.glb',
    tintHex: '#a76ef5',
    summary: 'Broad, ribbon-like coenocytic tubes lacking cross-walls, branching at wide ~90° angles.',
    microHint: 'Broad uninterrupted ribbon tubes with zero septa and wide 90° branches.',
    questions: [
      {
        prompt: 'Wide, ribbon-like continuous coenocytic tubes lacking cross-walls with 90° branches',
        answer: 'Aseptate Hyphae',
      },
    ],
  },

  // Phase 2: Land & Jungle Fungal Spores (10 unique spore types, all 30 user prompts)
  {
    id: 'arthroconidia',
    name: 'Arthroconidia',
    kind: 'spore',
    habitat: 'jungle',
    tintHex: '#f5b841',
    summary: 'Barrel-shaped asexual spores formed when existing hyphal segments fragment apart.',
    microHint: 'Alternating barrel-shaped cells snapping directly out of a segmented hypha.',
    questions: [
      { prompt: 'Spores from hyphal fragmentation', answer: 'Arthroconidia' },
      { prompt: 'Spores in Coccidioides mold', answer: 'Arthroconidia' },
      { prompt: 'Spores from broken hyphae', answer: 'Arthroconidia' },
      { prompt: 'Barrel-shaped spores of Coccidioides', answer: 'Arthroconidia' },
      { prompt: 'Hyphal segments becoming spores', answer: 'Arthroconidia' },
      { prompt: 'Conidia formed by fragmentation', answer: 'Arthroconidia' },
    ],
  },
  {
    id: 'phialoconidia',
    name: 'Phialoconidia',
    kind: 'spore',
    habitat: 'flower',
    tintHex: '#39d996',
    summary: 'Asexual chains of conidia extruded from flask-shaped phialides on Aspergillus or Penicillium brushes.',
    microHint: 'Flask-shaped phialide tips extruding beaded spore chains in radiating or brush heads.',
    questions: [
      { prompt: 'Spores on an Aspergillus head', answer: 'Phialoconidia' },
      { prompt: 'Spores on Penicillium brushes', answer: 'Phialoconidia' },
      { prompt: 'Spores on an Aspergillus conidiophore', answer: 'Phialoconidia' },
      { prompt: 'Spores on Penicillium conidiophores', answer: 'Phialoconidia' },
    ],
  },
  {
    id: 'ascospores',
    name: 'Ascospores',
    kind: 'spore',
    habitat: 'jungle',
    requiresRain: true,
    tintHex: '#7ef252',
    summary: 'Sexual spores—typically eight—formed inside a protective sac called an ascus.',
    microHint: 'Translucent pod-like ascus sac enclosing eight neat golden sexual spores.',
    questions: [
      { prompt: 'Sexual spores inside a sac', answer: 'Ascospores' },
      { prompt: 'Often eight spores per ascus', answer: 'Ascospores' },
      { prompt: 'Sexual spores of Ascomycota', answer: 'Ascospores' },
      { prompt: 'Spores inside Saccharomyces asci', answer: 'Ascospores' },
      { prompt: 'Spores enclosed in asci', answer: 'Ascospores' },
    ],
  },
  {
    id: 'basidiospores',
    name: 'Basidiospores',
    kind: 'spore',
    habitat: 'mushroom',
    requiresRain: true,
    tintHex: '#b366ff',
    summary: 'Sexual spores—often four—borne externally on club-shaped basidia along mushroom gills.',
    microHint: 'Club-shaped basidium perched on mushroom gills holding four external spores.',
    questions: [
      { prompt: 'Sexual spores on mushroom gills', answer: 'Basidiospores' },
      { prompt: 'Often four spores per basidium', answer: 'Basidiospores' },
      { prompt: 'Sexual spores of Basidiomycota', answer: 'Basidiospores' },
      { prompt: 'Sexual spores of Cryptococcus', answer: 'Basidiospores' },
    ],
  },
  {
    id: 'sporangiospores',
    name: 'Sporangiospores',
    kind: 'spore',
    habitat: 'bluff',
    tintHex: '#4ecdc4',
    summary: 'Asexual spores packed inside a stalked sporangium sac (characteristic of Mucor and Rhizopus).',
    microHint: 'Round globe-like sac atop an aerial stalk bursting with dark asexual spores.',
    questions: [
      { prompt: 'Asexual spores of Rhizopus', answer: 'Sporangiospores' },
      { prompt: 'Asexual spores of Mucor', answer: 'Sporangiospores' },
      { prompt: 'Asexual spores in a stalked sac', answer: 'Sporangiospores' },
    ],
  },
  {
    id: 'blastoconidia',
    name: 'Blastoconidia',
    kind: 'spore',
    habitat: 'flower',
    tintHex: '#ff7096',
    summary: 'Asexual budding daughter cells pinching off mother yeasts like Candida or Rhodotorula.',
    microHint: 'Oval mother yeast cells pinching out smaller daughter buds.',
    questions: [
      { prompt: 'Budding yeast cells', answer: 'Blastoconidia' },
      { prompt: 'Budding cells of Candida', answer: 'Blastoconidia' },
      { prompt: 'Budding cells of Rhodotorula', answer: 'Blastoconidia' },
    ],
  },
  {
    id: 'chlamydoconidia',
    name: 'Chlamydoconidia',
    kind: 'spore',
    habitat: 'jungle',
    tintHex: '#ffd166',
    summary: 'Large, thick-walled resting asexual spores formed at the tips of Candida pseudohyphae.',
    microHint: 'Enlarged, double-walled spherical resting cell sitting at a hyphal tip.',
    questions: [
      { prompt: 'Thick-walled cells found in Candida', answer: 'Chlamydoconidia' },
    ],
  },
  {
    id: 'zygospore',
    name: 'Zygospore',
    kind: 'spore',
    habitat: 'mushroom',
    requiresRain: true,
    tintHex: '#ff8c42',
    summary: 'Thick-walled dark sexual resting spore formed when two compatible Mucorales hyphae fuse.',
    microHint: 'Warty, thick-walled dark sphere suspended between two fusing hyphal bridges.',
    questions: [
      { prompt: 'Sexual resting spore of Rhizopus', answer: 'Zygospore' },
    ],
  },
  {
    id: 'tuberculate_macroconidia',
    name: 'Tuberculate macroconidia',
    kind: 'spore',
    habitat: 'bluff',
    tintHex: '#94f27f',
    summary: 'Large, gear-like spiked macroconidia diagnostic of the Histoplasma mold phase.',
    microHint: 'Distinctive cogwheel-like sphere studded with finger-like tubercles.',
    questions: [
      { prompt: 'Macroconidia of Histoplasma mold', answer: 'Tuberculate macroconidia' },
    ],
  },
  {
    id: 'spherule',
    name: 'Spherule',
    kind: 'spore',
    habitat: 'bluff',
    tintHex: '#5eead4',
    summary: 'Large thick-walled tissue form of Coccidioides packed tightly with hundreds of endospores.',
    microHint: 'Giant round tissue capsule brimming with tiny internal endospores.',
    questions: [
      { prompt: 'Tissue form of Coccidioides', answer: 'Spherule' },
      { prompt: 'Round tissue structure filled with endospores', answer: 'Spherule' },
    ],
  },
];

export function getChoicesForSpecimen(def: SpecimenDefinition, seed: number): string[] {
  if (def.kind === 'mycoral') {
    return [...MYCORAL_ANSWERS];
  }
  const pool = SPORE_ANSWERS.filter((a) => a !== def.name);
  // Deterministic shuffle of distractors based on seed
  const copy = [...pool];
  let s = seed + def.name.length * 17;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const choices = [def.name, copy[0], copy[1], copy[2]];
  for (let i = choices.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
}

export function getSpecimenDef(id: MorphologyId): SpecimenDefinition {
  return SPECIMEN_DEFS.find((d) => d.id === id) || SPECIMEN_DEFS[0];
}
