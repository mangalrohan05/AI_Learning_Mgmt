import { QuizQuestion } from '../src/lib/ai';

export interface SeedMaterialInput {
  id: string;
  name: string;
  summary: string;
  chunks: { content: string; page: number }[];
}

export interface SeedQuizInput {
  id: string;
  title: string;
  questions: QuizQuestion[];
}

export interface SeedUnitInput {
  moduleTitle: string;
  title: string;
  estimatedMinutes: number;
  learningObjectives: string[];
  searchQueries: string[];
  generatedContent?: {
    contentMarkdown: string;
    subRecap: string;
    microCheck: {
      question: string;
      options: string[];
      correctAnswer: number;
      explanation: string;
      conceptTag: string;
    }[];
  };
}

export interface SeedAssignmentInput {
  title: string;
  prompt: string;
  rubric: {
    difficulty: 'easy' | 'medium' | 'hard';
    assignmentType: 'analytical' | 'problem_solving' | 'case_study' | 'short_answer';
    estimatedMinutes: number;
    focusTopics: string[];
    criteria: string[];
    sampleLengthHint: string;
  };
}

export interface SeedCourseDefinition {
  id: string;
  title: string;
  description: string;
  inviteCode: string;
  enrollDefaultUsers: boolean;
  materials: SeedMaterialInput[];
  quizzes: SeedQuizInput[];
  trackTitle: string;
  trackOverview: string;
  units: SeedUnitInput[];
  assignments: SeedAssignmentInput[];
}

export const SEED_COURSES: SeedCourseDefinition[] = [
  {
    id: 'seed_course_chem_01',
    title: 'Organic Chemistry I: Mechanisms & Synthesis',
    description:
      'Master stereochemistry, substitution and elimination pathways (SN1, SN2, E1, E2), and multi-step functional group synthesis.',
    inviteCode: 'CHEM101A',
    enrollDefaultUsers: true,
    materials: [
      {
        id: 'seed_mat_chem_01',
        name: 'Chapter_06_Nucleophilic_Substitution.txt',
        summary:
          'Covers biomolecular SN2 backside attack (inversion of configuration, aprotic solvents, primary substrates) vs. unimolecular SN1 carbocation intermediates (racemization, protic solvents, tertiary stability).',
        chunks: [
          {
            page: 1,
            content:
              'Nucleophilic substitution proceeds via two limiting kinetic pathways. In the SN2 mechanism, the nucleophile attacks the electrophilic carbon from the backside (180 degrees relative to the leaving group) in a single concerted step. Because bond formation and leaving-group departure happen simultaneously, SN2 displays second-order kinetics: Rate = k[Substrate][Nucleophile]. Steric hindrance strongly slows SN2: methyl > 1° > 2° >> 3° (unreactive). Polar aprotic solvents (DMSO, acetone, DMF) accelerate SN2 by solvating cations while leaving the nucleophilic anion bare and reactive.',
          },
          {
            page: 2,
            content:
              'By contrast, the SN1 pathway is two-step and unimolecular. First, the leaving group ionizes spontaneously to form a trigonal-planar (sp2) carbocation intermediate — the slow rate-determining step (Rate = k[Substrate]). Second, the nucleophile attacks rapidly from either planar face, yielding largely racemized stereochemistry with slight preference for inversion due to ion-pair shielding. Polar protic solvents (water, ethanol, acetic acid) stabilize both the carbocation and anionic leaving group via dipole solvation and hydrogen bonding. Substrate reactivity favors hyperconjugation and resonance: 3° > allylic/benzylic > 2° >> 1°.',
          },
        ],
      },
      {
        id: 'seed_mat_chem_02',
        name: 'Chapter_07_Elimination_and_Stereochem.txt',
        summary:
          'Explains E2 concerted anti-periplanar elimination, Zaitsev vs. Hofmann regioselectivity with bulky bases, and E1 competition.',
        chunks: [
          {
            page: 1,
            content:
              'Elimination removes an H+ and a leaving group from adjacent alpha and beta carbons to form an alkene pi bond. The E2 pathway is concerted (Rate = k[Substrate][Base]) and strictly requires an anti-periplanar geometry (180° dihedral angle between the C–H and C–X bonds) so the sigma bonding orbital overlaps directly with the developing C–X antibonding orbital. Small strong bases like sodium ethoxide give the thermodynamic Zaitsev (more substituted) alkene major product, while sterically hindered bases such as potassium tert-butoxide (t-BuOK) abstract less-hindered protons to favor the Hofmann (less substituted) alkene.',
          },
          {
            page: 2,
            content:
              'Stereochemistry controls optical activity and diastereomeric outcomes. A chiral center with four distinct substituents is assigned (R) or (S) using Cahn-Ingold-Prelog atomic-number priority rules. In E2 reactions of substituted cyclohexanes, the leaving group and beta-hydrogen must both occupy axial positions (trans-diaxial) before elimination occurs rapidly; otherwise a ring flip is required first.',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_chem_01',
        title: 'SN1 vs. SN2 Kinetics & Solvents',
        questions: [
          {
            question:
              'Which solvent class maximizes the rate of an SN2 reaction using an anionic nucleophile such as CN−?',
            options: [
              'Polar aprotic solvents like DMSO or acetone',
              'Polar protic solvents like ethanol and water',
              'Pure nonpolar alkanes like hexane',
              'Concentrated aqueous strong acid',
            ],
            correctAnswer: 0,
            explanation:
              'Polar aprotic solvents solvate metal counterions without hydrogen-bonding to the nucleophile, keeping it unshielded and highly reactive.',
          },
          {
            question:
              'What is the expected stereochemical outcome when an optically pure (R)-substrate reacts exclusively by SN2?',
            options: [
              'Complete retention of configuration',
              '50:50 racemic mixture',
              '100% inversion of configuration',
              'Formation of a carbocation intermediate',
            ],
            correctAnswer: 2,
            explanation:
              'Concerted backside attack at 180° inverts the tetrahedral geometry around the stereocenter.',
          },
          {
            question:
              'If the concentration of both tert-butyl bromide and water is doubled in an SN1 solvolysis reaction, what happens to the reaction rate?',
            options: [
              'It quadruples',
              'It doubles',
              'It remains unchanged',
              'It halves due to steric shielding',
            ],
            correctAnswer: 1,
            explanation:
              'SN1 rate = k[Substrate], so only doubling the alkyl halide concentration doubles the rate-determining ionization step.',
          },
          {
            question:
              'Which substrate is essentially unreactive toward SN2 displacement under standard conditions?',
            options: [
              '1-bromobutane',
              'Bromomethane',
              '2-bromo-2-methylpropane (tert-butyl bromide)',
              'Benzyl bromide',
            ],
            correctAnswer: 2,
            explanation:
              'Three bulky alkyl groups block the backside trajectory of the incoming nucleophile on a tertiary carbon.',
          },
          {
            question:
              'Why is allylic bromide faster in SN1 solvolysis than an ordinary primary alkyl bromide?',
            options: [
              'Allylic cations are resonance-stabilized across conjugated carbons',
              'Allylic substrates force a concerted 4-membered transition state',
              'Bromine cannot leave primary saturated carbons',
              'Allylic C–Br bonds have higher bond dissociation energy',
            ],
            correctAnswer: 0,
            explanation:
              'Delocalization of the positive charge over two p-orbitals drastically lowers the activation barrier to ionization.',
          },
        ],
      },
      {
        id: 'seed_quiz_chem_02',
        title: 'Elimination Geometry & Regioselectivity',
        questions: [
          {
            question: 'What geometric relationship between beta-H and the leaving group is required for E2?',
            options: ['Syn-eclipsed', 'Anti-periplanar (180°)', 'Gauche (60°)', 'Planar carbocation'],
            correctAnswer: 1,
            explanation:
              'Anti-periplanar alignment enables optimal orbital overlap as the C–H sigma electrons donate into C–X sigma*.',
          },
          {
            question: 'Which reagent favors the less-substituted Hofmann alkene from 2-bromobutane?',
            options: ['NaOCH2CH3 in ethanol', 'KOC(CH3)3 (t-BuOK)', 'NaCN in DMSO', 'H2O heat'],
            correctAnswer: 1,
            explanation:
              'Bulky tert-butoxide experiences severe steric clash approaching internal hydrogens and selectively removes terminal methyl protons.',
          },
          {
            question: 'In substituted cyclohexanes, E2 occurs fastest when the leaving group is:',
            options: [
              'Equatorial next to an equatorial beta-H',
              'Axial next to a trans-diaxial beta-H',
              'Bonded to an sp2 ring carbon',
              'Cis to a bulky tert-butyl anchor',
            ],
            correctAnswer: 1,
            explanation:
              'Only trans-diaxial ring substituents satisfy the 180° anti-periplanar stereoelectronic requirement.',
          },
          {
            question: 'Higher reaction temperatures generally favor elimination over substitution because:',
            options: [
              'Elimination increases total particle count and entropy (ΔS > 0)',
              'Substitution becomes endothermic above 25°C',
              'Alkenes have lower molecular weight',
              'Solvents evaporate at higher enthalpy',
            ],
            correctAnswer: 0,
            explanation:
              'Turning 2 reactants into 3 products increases ΔS, making -TΔS increasingly favorable at elevated temperatures.',
          },
          {
            question: 'Comparing Zaitsev vs. Hofmann alkenes, the more substituted alkene is usually more stable because of:',
            options: [
              'Hyperconjugation and stronger sp2–sp3 C–C sigma bonds',
              'Reduced dipole moment in aprotic media',
              'Higher steric strain across the double bond',
              'Lack of beta hydrogens',
            ],
            correctAnswer: 0,
            explanation:
              'Alkyl substituents stabilize the empty pi* antibonding character via hyperconjugation and stronger sp2–sp3 sigma bonding.',
          },
        ],
      },
    ],
    trackTitle: 'Mechanisms & Synthesis Mastery Path',
    trackOverview: 'Step-by-step progression through stereochemistry, SN1/SN2 kinetics, and E1/E2 competition.',
    units: [
      {
        moduleTitle: 'Module 1: Substitution Kinetics',
        title: 'SN2 Backside Attack vs. SN1 Ionization',
        estimatedMinutes: 20,
        learningObjectives: [
          'Distinguish first-order vs second-order rate laws cleanly',
          'Predict stereochemical inversion vs racemization',
        ],
        searchQueries: ['SN2 backside attack aprotic', 'SN1 carbocation racemization'],
        generatedContent: {
          contentMarkdown:
            '## Limiting Substitution Mechanisms\n\nWhen predicting organic reactivity, start by separating **bond making** from **bond breaking**:\n\n1. **SN2 (Concerted Backside Attack):** One transition state, second-order rate `Rate = k[R–X][Nu−]`, guaranteed stereochemical inversion, and strong preference for unhindered methyl/primary carbons in polar aprotic solvents (DMSO, acetone).\n2. **SN1 (Stepwise Carbocation):**Leaving group exits first to give an `sp2` planar carbocation (`Rate = k[R–X]`), followed by fast capture from both faces yielding racemic products. Polar protic solvents stabilize the charged transition state.',
          subRecap:
            'Strong unhindered nucleophiles + primary/methyl carbons drive concerted SN2 inversion; stable tertiary carbocations + weak protic nucleophiles undergo stepwise SN1 ionization.',
          microCheck: [
            {
              question: 'Which substrate-solvent pair reacts fastest via SN2?',
              options: [
                '1-bromopropane + NaI in acetone',
                'tert-butyl bromide + NaI in water',
                '2-bromopropane + H2O heat',
              ],
              correctAnswer: 0,
              explanation:
                'Primary substrate with strong nucleophile I− in polar aprotic acetone is classic fast SN2.',
              conceptTag: 'SN2 rate factors',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Substitution Kinetics',
        title: 'Solvent Effects & Carbocation Rearrangements',
        estimatedMinutes: 20,
        learningObjectives: ['Explain protic vs aprotic solvation shells', 'Identify 1,2-hydride and methyl shifts'],
        searchQueries: ['protic aprotic solvent nucleophilic', 'carbocation rearrangement'],
      },
      {
        moduleTitle: 'Module 2: Elimination Pathways',
        title: 'E2 Anti-Periplanar Geometry & Zaitsev/Hofmann Rules',
        estimatedMinutes: 25,
        learningObjectives: ['Determine trans-diaxial ring conformers', 'Choose bases for Hofmann selectivity'],
        searchQueries: ['E2 anti periplanar cyclohexane', 'Hofmann bulky base'],
      },
      {
        moduleTitle: 'Module 2: Elimination Pathways',
        title: 'Deciding SN1 vs SN2 vs E1 vs E2 on Exam Problems',
        estimatedMinutes: 25,
        learningObjectives: ['Apply the substrate-reagent-solvent decision matrix cleanly'],
        searchQueries: ['competition SN1 SN2 E1 E2'],
      },
    ],
    assignments: [
      {
        title: 'Competing Pathways: Solvent, Substrate & Elimination Design',
        prompt:
          'Analyze the competing mechanisms in each transformation below:\n\n1. Compare the reaction of **(R)-2-bromopentane** with **(a)** `NaSH` in `DMSO` vs. **(b)** warm `ethanol` alone. Identify the dominant pathway, rate law, and exact 3D stereochemical product in both cases.\n2. Propose a base and solvent to convert **1-bromo-1-methylcyclohexane** predominantly into the *less-substituted* exocyclic alkene, explaining steric and conformational constraints.\n3. Explain why **2-bromo-3-methylbutane** treated with aqueous AgNO3 yields an unexpected tertiary alcohol alongside the expected secondary product.',
        rubric: {
          difficulty: 'medium',
          assignmentType: 'analytical',
          estimatedMinutes: 35,
          focusTopics: ['SN2 vs SN1', 'Zaitsev vs Hofmann', 'Carbocation rearrangements'],
          criteria: [
            'Accurately states SN2 (inversion + second-order rate) for NaSH/DMSO vs solvolysis for EtOH',
            'Selects bulky base (e.g. t-BuOK) for Hofmann regioselectivity and explains steric access',
            'Draws/explains the 1,2-hydride shift converting 2° to 3° carbocation under SN1 conditions',
          ],
          sampleLengthHint: '250–400 words covering all 3 numbered parts explicitly',
        },
      },
      {
        title: 'Cyclohexane Conformations & Trans-Diaxial E2 Drill',
        prompt:
          'Consider cis- and trans-isomers of **1-bromo-4-tert-butylcyclohexane** treated with `NaOEt` in ethanol:\n\n1. Sketch/describe the lowest-energy chair conformation of each isomer.\n2. Predict which isomer undergoes E2 elimination rapidly at room temperature and explain using the **anti-periplanar stereoelectronic requirement**.\n3. Show what product dominates if `NaOEt` is replaced by `NaCN` in DMF.',
        rubric: {
          difficulty: 'hard',
          assignmentType: 'problem_solving',
          estimatedMinutes: 30,
          focusTopics: ['Trans-diaxial E2', 'Chair flips', 'Substitution vs Elimination'],
          criteria: [
            'Places tert-butyl strictly equatorial in the locked chair conformation',
            'Identifies cis-isomer as putting Br axial for rapid trans-diaxial E2 with axial beta-H',
            'Correctly analyzes SN2 stereochemical inversion with NaCN in DMF',
          ],
          sampleLengthHint: '200–350 words addressing conformations and kinetic rates',
        },
      },
    ],
  },
  {
    id: 'seed_course_econ_02',
    title: 'Principles of Microeconomics & Market Design',
    description:
      'Analyze consumer choice, price elasticity, market equilibrium, oligopoly game theory, and externalities.',
    inviteCode: 'ECON202M',
    enrollDefaultUsers: true,
    materials: [
      {
        id: 'seed_mat_econ_01',
        name: 'Module_01_Elasticity_and_Tax_Incidence.txt',
        summary:
          'Examines price elasticity of demand and supply, total revenue test, and how relative elasticity dictates tax burden sharing.',
        chunks: [
          {
            page: 1,
            content:
              'Price elasticity of demand measures the responsiveness of quantity demanded to a percentage change in price: Ed = (%ΔQ) / (%ΔP). When |Ed| > 1, demand is elastic and lowering price increases total revenue (P × Q) because the percentage gain in volume exceeds the percentage price drop. When |Ed| < 1, demand is inelastic (e.g., insulin or short-run utilities) and raising price lifts revenue. Availability of close substitutes, share of household budget, and adjustment time horizon are the main drivers of elasticity.',
          },
          {
            page: 2,
            content:
              'A per-unit excise tax drives a wedge between buyer price Pb and seller net price Ps, shrinking equilibrium quantity and creating deadweight loss (DWL). Crucially, statutory tax collection does not determine who pays economically: economic tax incidence falls disproportionately on whichever side of the market is MORE inelastic (less sensitive to price changes). If demand is steep and supply is flat, buyers absorb most of the burden.',
          },
        ],
      },
      {
        id: 'seed_mat_econ_02',
        name: 'Module_02_Game_Theory_and_Externalities.txt',
        summary:
          'Covers Nash equilibrium, Prisoner’s Dilemma in oligopolies, negative externalities, Pigouvian taxes, and the Coase Theorem.',
        chunks: [
          {
            page: 1,
            content:
              'In oligopolistic markets with few dominant firms, strategic interdependence turns pricing into a game. A Nash Equilibrium occurs when no player can raise their payoff by unilaterally changing strategy given rivals’ choices. In a single-shot Prisoner’s Dilemma, mutual cartel price-fixing yields the highest joint profit, yet each firm holds a dominant strategy to undercut secretly—producing lower prices for consumers unless repeated interaction enables credible punishment triggers.',
          },
          {
            page: 2,
            content:
              'Externalities arise when private marginal cost (MPC) diverges from social marginal cost (MSC). Without intervention, polluting factories overproduce relative to the socially optimal output where MSB = MSC. Pigouvian taxes equal to marginal external damage at the efficient output internalize the externality. Alternatively, the Coase Theorem shows that with clearly defined property rights and zero transaction costs, private bargaining restores efficiency regardless of initial entitlement.',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_econ_01',
        title: 'Elasticity & Deadweight Loss Assessment',
        questions: [
          {
            question:
              'A coffee shop lowers latte prices by 10% and daily volume rises by 18%. Demand is:',
            options: [
              'Inelastic, and total revenue falls',
              'Elastic, and total revenue increases',
              'Unit elastic, leaving revenue unchanged',
              'Perfectly inelastic',
            ],
            correctAnswer: 1,
            explanation: '|Ed| = 18% / 10% = 1.8 (> 1), so percentage quantity growth outweighs the price cut.',
          },
          {
            question:
              'If a $2 excise tax is imposed on a good with highly inelastic demand and very elastic supply, who bears most of the tax?',
            options: [
              'Buyers via a higher market price',
              'Sellers via lower net revenue',
              'Split strictly 50/50 by law',
              'Neither side suffers deadweight loss',
            ],
            correctAnswer: 0,
            explanation: 'Tax incidence always falls heavier on the more price-insensitive (inelastic) side.',
          },
          {
            question: 'What creates deadweight loss (DWL) when a per-unit tax is enacted?',
            options: [
              'Transfer of revenue to the government',
              'Mutually beneficial trades that no longer occur below the tax wedge',
              'Increased producer surplus',
              'Shifting of consumer preferences',
            ],
            correctAnswer: 1,
            explanation:
              'Trades where buyer willingness to pay exceeds seller marginal cost—but by less than the tax—are lost.',
          },
          {
            question: 'Which product is likely to have the lowest short-run price elasticity of demand?',
            options: [
              'A specific brand of bottled water',
              'Life-saving prescription insulin',
              'Luxury restaurant dining',
              'Midweek domestic airfare',
            ],
            correctAnswer: 1,
            explanation: 'No close substitutes and medical necessity make insulin demand strongly inelastic.',
          },
          {
            question: 'Moving along a downward-sloping linear demand curve from high price to low price, elasticity:',
            options: [
              'Stays constant everywhere',
              'Transitions from elastic to unit elastic to inelastic',
              'Starts inelastic and turns elastic',
              'Equals zero at the midpoint',
            ],
            correctAnswer: 1,
            explanation: 'At high P and low Q, |Ed| > 1; at the midpoint |Ed| = 1; near the Q-intercept |Ed| < 1.',
          },
        ],
      },
      {
        id: 'seed_quiz_econ_02',
        title: 'Game Theory & Pigouvian Policies',
        questions: [
          {
            question: 'In a pure-strategy Nash Equilibrium:',
            options: [
              'Every player earns the maximum social welfare',
              'No player has a profitable unilateral deviation',
              'Collusion is legally enforced',
              'Only one player has a dominant strategy',
            ],
            correctAnswer: 1,
            explanation: 'Each player plays their best response to rivals’ strategies simultaneously.',
          },
          {
            question: 'For a production process causing a negative externality, the unregulated competitive market:',
            options: [
              'Underproduces because MSC < MPC',
              'Overproduces because firms ignore external costs (MSC > MPC)',
              'Reaches social efficiency automatically',
              'Has zero consumer surplus',
            ],
            correctAnswer: 1,
            explanation: 'Producers equate price with private marginal cost instead of the higher social marginal cost.',
          },
          {
            question: 'A Pigouvian corrective tax should ideally be set equal to:',
            options: [
              'Average total production cost',
              'Marginal external cost evaluated at the socially efficient quantity',
              'Total historical cleanup expenditure',
              'Zero if firms are large monopolies',
            ],
            correctAnswer: 1,
            explanation: 'Raising private marginal cost by marginal external harm aligns private incentives with MSB = MSC.',
          },
          {
            question: 'Under the Coase Theorem, private negotiation fails to fix externalities in real-world pollution mainly due to:',
            options: [
              'High transaction costs and coordination barriers across many affected parties',
              'Downward-sloping demand',
              'Lack of diminishing returns',
              'Consumer income effects',
            ],
            correctAnswer: 0,
            explanation: 'Coase efficiency assumes negligible bargaining and monitoring costs across stakeholders.',
          },
          {
            question: 'Two airlines competing on fares form a classic Prisoner’s Dilemma when:',
            options: [
              'Discounting dominates individually even though mutual high fares yield higher joint profit',
              'Fixed costs are zero',
              'Both charge marginal cost permanently',
              'Entry barriers vanish',
            ],
            correctAnswer: 0,
            explanation: 'Individual temptation to undercut steals market share, eroding joint industry profit.',
          },
        ],
      },
    ],
    trackTitle: 'Microeconomic Theory & Policy Track',
    trackOverview: 'Build intuition across supply-demand elasticity, welfare wedges, strategic games, and externality correction.',
    units: [
      {
        moduleTitle: 'Module 1: Elasticity & Welfare',
        title: 'Elasticity Drivers & Revenue Intuition',
        estimatedMinutes: 20,
        learningObjectives: ['Compute percentage vs arc elasticity', 'Apply the total revenue test'],
        searchQueries: ['price elasticity total revenue', 'substitutes elasticity'],
        generatedContent: {
          contentMarkdown:
            '## Why Elasticity Governs Pricing Power\n\nElasticity measures **responsiveness**, not slope. Even on a straight line, moving downward flips demand from elastic (upper left, `|Ed| > 1`) to inelastic (lower right, `|Ed| < 1`).\n\n- **Elastic Zone:** Price cuts raise total revenue (`TR = P × Q`).\n- **Inelastic Zone:** Price hikes raise total revenue because few customers leave.',
          subRecap: 'Match pricing decisions to the percentage sensitivity of your buyers rather than raw unit slope.',
          microCheck: [
            {
              question: 'If transit ridership drops only 3% after a 15% fare increase, daily ticket revenue:',
              options: ['Increases', 'Decreases', 'Drops to zero'],
              correctAnswer: 0,
              explanation: 'Inelastic demand (|Ed| = 0.2) means higher prices increase total revenue.',
              conceptTag: 'Total revenue test',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Elasticity & Welfare',
        title: 'Tax Incidence & Deadweight Loss Triangles',
        estimatedMinutes: 20,
        learningObjectives: ['Explain statutory vs economic incidence'],
        searchQueries: ['tax incidence inelastic buyer seller'],
      },
      {
        moduleTitle: 'Module 2: Strategic Behavior',
        title: 'Nash Equilibrium & Oligopoly Dilemma',
        estimatedMinutes: 20,
        learningObjectives: ['Solve payoff matrices for dominant strategies'],
        searchQueries: ['Nash equilibrium dominant strategy oligopoly'],
      },
      {
        moduleTitle: 'Module 2: Market Failures',
        title: 'Externalities, Pigouvian Taxes & Coase Bargaining',
        estimatedMinutes: 25,
        learningObjectives: ['Contrast Pigouvian regulation with Coase property rights'],
        searchQueries: ['Pigouvian tax marginal external cost Coase'],
      },
    ],
    assignments: [
      {
        title: 'City Carbon Tax & Commuter Incidence Analysis',
        prompt:
          'A city proposes a **$0.50/liter fuel tax** on urban gasoline stations to reduce tailpipe emissions:\n\n1. Using elasticity principles, explain why commuters absorb most of this tax in the first 3 months while absorbing much less over a 5-year horizon.\n2. Contrast the **Pigouvian rationale** for taxing emissions directly vs. subsidizing electric buses.\n3. Explain why the **Coase Theorem** struggles to resolve urban air pollution through private driver-resident bargaining.',
        rubric: {
          difficulty: 'medium',
          assignmentType: 'case_study',
          estimatedMinutes: 30,
          focusTopics: ['Time-horizon elasticity', 'Tax incidence', 'Pigouvian tax', 'Coase theorem'],
          criteria: [
            'Connects short-run inelastic demand (fixed commute/cars) to long-run substitutes (EVs, transit)',
            'Correctly identifies MSC > MPC wedge and marginal external cost equalization',
            'Cites prohibitive multi-party transaction costs as the Coase breakdown',
          ],
          sampleLengthHint: '250–380 words addressing all 3 policy questions',
        },
      },
      {
        title: 'Duopoly Price-Match Payoff Matrix',
        prompt:
          'Two competing broadband providers (Firm A and Firm B) independently choose between **High Price ($70)** or **Promo Price ($45)**.\n\n1. Explain why mutual **Promo Price** can remain the unique Nash Equilibrium even when both firms earn 40% higher profits at **$70**.\n2. Analyze how a **most-favored-customer price-matching guarantee** can paradoxically turn cooperation into the stable equilibrium.',
        rubric: {
          difficulty: 'hard',
          assignmentType: 'analytical',
          estimatedMinutes: 30,
          focusTopics: ['Prisoners dilemma', 'Nash equilibrium', 'Strategic commitment'],
          criteria: [
            'Shows dominant incentive to defect unilaterally in one-shot pricing',
            'Explains how price-matching destroys short-run gains from secret undercutting',
          ],
          sampleLengthHint: '200–320 words with payoff logic',
        },
      },
    ],
  },
  {
    id: 'seed_course_bio_03',
    title: 'Cellular Biology & Metabolic Pathways',
    description:
      'Explore membrane transport gradients, cellular respiration energetics (ATP yield & ETC), and modern gene regulation.',
    inviteCode: 'BIOL301C',
    enrollDefaultUsers: true,
    materials: [
      {
        id: 'seed_mat_bio_01',
        name: 'Lecture_03_Respiration_and_ATP_Synthase.txt',
        summary:
          'Tracks carbon and electron flow from glycolysis through the citric acid cycle and oxidative phosphorylation.',
        chunks: [
          {
            page: 1,
            content:
              'Glycolysis takes place in the cytosol without requiring molecular oxygen, splitting one 6-carbon glucose into two 3-carbon pyruvate molecules with a net yield of 2 ATP (via substrate-level phosphorylation) and 2 NADH. Under aerobic conditions, pyruvate enters the mitochondrial matrix and is oxidized to acetyl-CoA, feeding the citric acid cycle (Krebs cycle), which generates NADH, FADH2, GTP/ATP, and releases CO2.',
          },
          {
            page: 2,
            content:
              'Oxidative phosphorylation couples NADH and FADH2 oxidation along the inner mitochondrial membrane electron transport chain (Complexes I–IV) to proton pumping into the intermembrane space. Oxygen serves as the terminal electron acceptor at Complex IV, forming water. The resulting electrochemical proton gradient (proton-motive force) drives proton flow back through ATP synthase rotor subunits, catalyzing bulk ATP generation (~28–32 ATP per glucose).',
          },
        ],
      },
      {
        id: 'seed_mat_bio_02',
        name: 'Lecture_05_Membrane_Transport_and_CRISPR.txt',
        summary:
          'Compares passive channels, Na+/K+ ATPase active transport, and CRISPR-Cas9 RNA-guided genome editing.',
        chunks: [
          {
            page: 1,
            content:
              'Cells maintain steep electrochemical gradients using primary active transporters such as the Na+/K+-ATPase, which hydrolyzes 1 ATP per cycle to export 3 Na+ ions out and import 2 K+ ions in. Secondary active co-transporters then harvest the inward Na+ gradient to pull glucose into intestinal epithelial cells against its concentration gradient.',
          },
          {
            page: 2,
            content:
              'In bacterial adaptive immunity and biotechnology, CRISPR-Cas9 uses a programmable single-guide RNA (sgRNA) to direct the Cas9 endonuclease to a complementary 20-nucleotide DNA target adjacent to a Protospacer Adjacent Motif (PAM, typically 5′-NGG-3′). Cas9 creates a double-strand break repaired either by error-prone non-homologous end joining (NHEJ, useful for gene knockouts) or homology-directed repair (HDR, enabling precise edits).',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_bio_01',
        title: 'Bioenergetics & Chemiosmosis Check',
        questions: [
          {
            question: 'Where do the reactions of glycolysis occur inside a eukaryotic cell?',
            options: ['Mitochondrial matrix', 'Cytosol', 'Intermembrane space', 'Smooth ER'],
            correctAnswer: 1,
            explanation: 'Glycolysis enzymes are soluble in the cytosol and function under aerobic or anaerobic conditions.',
          },
          {
            question: 'What is the direct role of molecular oxygen (O2) in aerobic cellular respiration?',
            options: [
              'It phosphorylates glucose during step 1',
              'It acts as the final electron acceptor at Complex IV of the ETC',
              'It pumps protons directly through ATP synthase',
              'It splits pyruvate into lactate',
            ],
            correctAnswer: 1,
            explanation:
              'Without O2 accepting low-energy electrons at Complex IV, electron flow backs up and proton pumping halts.',
          },
          {
            question: 'How does uncoupling the inner mitochondrial membrane (making it leaky to H+) affect O2 consumption and ATP output?',
            options: [
              'Both O2 use and ATP synthesis stop immediately',
              'O2 consumption stays high or rises while ATP synthesis drops drastically',
              'ATP doubles while NADH stops oxidizing',
              'Glycolysis ceases completely',
            ],
            correctAnswer: 1,
            explanation:
              'Dissipating the proton gradient removes back-pressure on the ETC while bypassing ATP synthase.',
          },
          {
            question: 'During fermentation when oxygen is absent, cells reduce pyruvate mainly in order to:',
            options: [
              'Regenerate NAD+ so glycolysis can keep producing 2 net ATP',
              'Run the citric acid cycle faster',
              'Produce FADH2 inside the nucleus',
              'Activate Complex IV without O2',
            ],
            correctAnswer: 0,
            explanation:
              'Recycling NADH back to NAD+ prevents glycolysis from stalling at glyceraldehyde-3-phosphate dehydrogenase.',
          },
          {
            question: 'Which membrane transporter uses ATP hydrolysis directly to export 3 Na+ for every 2 K+ imported?',
            options: [
              'SGLT1 glucose symporter',
              'Na+/K+-ATPase pump',
              'Aquaporin channel',
              'Voltage-gated Ca2+ channel',
            ],
            correctAnswer: 1,
            explanation: 'The sodium-potassium pump is an electrogenic P-type ATPase driving cellular resting gradients.',
          },
        ],
      },
      {
        id: 'seed_quiz_bio_02',
        title: 'Membrane Gradients & CRISPR Mechanisms',
        questions: [
          {
            question: 'What sequence motif must sit immediately next to the DNA target for Streptococcus pyogenes Cas9 to cleave?',
            options: ['TATA box', '5′-NGG-3′ PAM sequence', 'Poly-A tail', 'Shine-Dalgarno site'],
            correctAnswer: 1,
            explanation: 'PAM recognition precedes R-loop unwinding so Cas9 avoids self-cleaving the bacterial CRISPR array.',
          },
          {
            question: 'To disrupt a gene via frameshift insertions or deletions (knockout), Cas9 relies primarily on:',
            options: ['NHEJ repair', 'Base excision repair', 'Spliceosome looping', 'Ribosomal slippage'],
            correctAnswer: 0,
            explanation: 'Non-homologous end joining stitches cut DNA rapidly without a template, introducing small indels.',
          },
          {
            question: 'Secondary active transport of glucose into gut cells stops immediately if you inhibit:',
            options: [
              'The Na+/K+-ATPase maintaining the inward sodium gradient',
              'DNA polymerase delta',
              'Nuclear pore exportins',
              'Golgi glycosylation',
            ],
            correctAnswer: 0,
            explanation: 'SGLT symporters depend on the electrochemical Na+ gradient sustained by Na+/K+-ATPase.',
          },
          {
            question: 'Which CRISPR repair pathway enables precise knock-in of a corrected exon using a donor DNA template?',
            options: ['HDR (Homology-Directed Repair)', 'Mismatch scanning', 'Frameshift rescue', 'RNAi'],
            correctAnswer: 0,
            explanation: 'HDR copies sequence information from an engineered homologous donor DNA template.',
          },
          {
            question: 'Why does FADH2 yield slightly less ATP than NADH in oxidative phosphorylation?',
            options: [
              'FADH2 donates electrons at Complex II, bypassing proton pumping at Complex I',
              'FADH2 stays trapped inside the cytosol',
              'FADH2 blocks Complex IV oxygen binding',
              'FADH2 does not carry high-energy electrons',
            ],
            correctAnswer: 0,
            explanation: 'Entering via Complex II pumps fewer protons (6 H+ vs 10 H+ per NADH) across the membrane.',
          },
        ],
      },
    ],
    trackTitle: 'Cell Energetics & Gene Editing Sequence',
    trackOverview: 'Follow ATP generation, transmembrane gradients, and RNA-guided CRISPR engineering step by step.',
    units: [
      {
        moduleTitle: 'Module 1: Energy Metabolism',
        title: 'Glycolysis, Pyruvate Oxidation & Krebs Cycle',
        estimatedMinutes: 20,
        learningObjectives: ['Track ATP vs NADH accounting step by step'],
        searchQueries: ['glycolysis NADH Krebs cycle'],
        generatedContent: {
          contentMarkdown:
            '## From Glucose to Electron Carriers\n\nComplete aerobic oxidation splits energy extraction across compartments:\n\n- **Cytosol (Glycolysis):** Investment of 2 ATP, payoff of 4 ATP + 2 NADH (**Net 2 ATP**).\n- **Mitochondrial Matrix (Krebs):** Converts acetyl-CoA into CO2 while harvesting **NADH and FADH2** rather than large direct ATP.',
          subRecap: 'Most glucose energy sits temporarily inside NADH/FADH2 waiting for chemiosmosis.',
          microCheck: [
            {
              question: 'Why must cells recycle NADH to NAD+ during anaerobic exercise?',
              options: [
                'Glycolysis halts without NAD+ to oxidize sugar intermediates',
                'Oxygen becomes toxic without NADH',
                'NADH turns directly into glucose',
              ],
              correctAnswer: 0,
              explanation: 'Fermentation restores NAD+ so substrate-level 2 ATP yield continues.',
              conceptTag: 'Fermentation NAD+ regeneration',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Energy Metabolism',
        title: 'Electron Transport & ATP Synthase Rotor Mechanics',
        estimatedMinutes: 25,
        learningObjectives: ['Explain proton-motive force and uncouplers'],
        searchQueries: ['Complex IV terminal electron acceptor ATP synthase'],
      },
      {
        moduleTitle: 'Module 2: Membranes & Genomes',
        title: 'Primary vs Secondary Active Transport',
        estimatedMinutes: 20,
        learningObjectives: ['Relate Na+/K+ pump gradients to co-transport'],
        searchQueries: ['Na K ATPase secondary active transport'],
      },
      {
        moduleTitle: 'Module 2: Membranes & Genomes',
        title: 'CRISPR-Cas9 PAM Recognition & NHEJ vs HDR',
        estimatedMinutes: 20,
        learningObjectives: ['Design knockout vs knock-in editing strategies'],
        searchQueries: ['CRISPR Cas9 PAM NHEJ HDR'],
      },
    ],
    assignments: [
      {
        title: 'Mitochondrial Uncoupling & Anaerobic Failure Case Study',
        prompt:
          'A lab treats isolated active mitochondria with a protonophore compound (**DNP**) that ferries H+ freely across the inner mitochondrial membrane.\n\n1. Explain step by step why **oxygen consumption increases** while **ATP synthesis collapses**.\n2. Contrast DNP toxicity with **cyanide** (which binds Complex IV directly) in terms of ETC NADH levels and heat generation.',
        rubric: {
          difficulty: 'medium',
          assignmentType: 'case_study',
          estimatedMinutes: 30,
          focusTopics: ['Proton-motive force', 'ETC uncoupling', 'Complex IV inhibition'],
          criteria: [
            'Accurately explains dissipation of the electrochemical proton gradient lowering back-pressure',
            'States energy dissipates as heat in uncoupling vs complete ETC halt and high NADH in cyanide poisoning',
          ],
          sampleLengthHint: '220–350 words contrasting both mechanisms',
        },
      },
      {
        title: 'Designing a Therapeutic CRISPR Edit Strategy',
        prompt:
          'You aim to repair a single-base missense mutation in a dividing stem cell line.\n\n1. Explain why choosing **HDR** over **NHEJ** is critical here and list what components you must co-deliver with Cas9.\n2. Describe the exact role of the **5′-NGG-3′ PAM site** and what happens if the patient’s target locus lacks a nearby PAM.',
        rubric: {
          difficulty: 'hard',
          assignmentType: 'analytical',
          estimatedMinutes: 30,
          focusTopics: ['CRISPR PAM', 'HDR vs NHEJ', 'Guide RNA design'],
          criteria: [
            'Requires sgRNA + Cas9 + homologous repair donor template for point correction',
            'Explains Cas9 binding/unwinding dependency on PAM and potential need for PAM-flexible variants',
          ],
          sampleLengthHint: '200–320 words covering both parts',
        },
      },
    ],
  },
  {
    id: 'seed_course_ml_04',
    title: 'Applied Machine Learning & Optimization',
    description:
      'Build intuition and rigor in gradient descent, regularization, bias-variance decomposition, trees, and model evaluation.',
    inviteCode: 'ML404OPT',
    enrollDefaultUsers: true,
    materials: [
      {
        id: 'seed_mat_ml_01',
        name: 'Week_02_Optimization_and_Generalization.txt',
        summary:
          'Details batch/SGD/Adam optimization, learning-rate instability, bias-variance tradeoff, and L1 vs L2 regularization.',
        chunks: [
          {
            page: 1,
            content:
              'Training parametric models minimizes an empirical risk objective L(theta) via iterative gradient steps: theta_{t+1} = theta_t - eta * grad(L). Choosing step size eta cleanly is critical: too small converges slowly or stalls in flat saddles; too large overshoots curved valleys and diverges. Mini-batch SGD trades exact gradient smoothness for fast wall-clock updates whose gradient noise helps escape sharp local minima. Momentum and Adam adapt step scales per parameter across ill-conditioned loss surfaces.',
          },
          {
            page: 2,
            content:
              'Expected test error decomposes into Bias^2 + Variance + Irreducible Noise. Overly simple models suffer high bias (underfitting both train and validation sets). Overly flexible unregularized models achieve tiny training loss while memorizing noise (high variance / overfitting). L2 regularization (Ridge) shrinks weights smoothly toward zero with proportional pressure, while L1 (Lasso) promotes exact zero weights (feature sparsity) due to diamond constraint corners.',
          },
        ],
      },
      {
        id: 'seed_mat_ml_02',
        name: 'Week_05_Ensembles_and_Metrics.txt',
        summary:
          'Compares Random Forest bagging vs Gradient Boosted Trees, precision-recall under class imbalance, and data leakage traps.',
        chunks: [
          {
            page: 1,
            content:
              'Decision trees partition feature space recursively using impurity metrics such as Gini impurity or Shannon entropy. Because single deep trees carry high variance, Random Forests use bootstrap aggregation (bagging) plus random feature subsampling at each split to decorrelate trees and slash variance. Gradient Boosted Trees (XGBoost/LightGBM) take the opposite approach: sequentially fitting shallow weak trees to residual errors to crush bias.',
          },
          {
            page: 2,
            content:
              'On imbalanced datasets (e.g., 1% fraud detection), raw classification accuracy is misleading because predicting the majority class gets 99% accuracy with zero utility. Instead evaluate Precision, Recall, F1, and PR-AUC. Crucially, scaling features or imputing means before splitting train/validation folds causes data leakage and over-optimistic evaluation.',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_ml_01',
        title: 'Optimization & Bias-Variance Diagnostics',
        questions: [
          {
            question:
              'A model achieves 99% training accuracy but only 62% validation accuracy. Which intervention directly targets this problem?',
            options: [
              'Increase model depth and remove regularization',
              'Increase L2 regularization, gather more training data, or reduce complexity',
              'Train for twice as many epochs without early stopping',
              'Standardize labels after testing',
            ],
            correctAnswer: 1,
            explanation:
              'Large gap between train and validation accuracy indicates high variance (overfitting).',
          },
          {
            question: 'Why does L1 regularization produce sparse feature weights while L2 keeps most weights small but nonzero?',
            options: [
              'L1 constant penalty derivative pushes small weights cleanly all the way to zero',
              'L2 is non-differentiable everywhere',
              'L1 doubles the learning rate on every epoch',
              'L2 removes features completely',
            ],
            correctAnswer: 0,
            explanation:
              'The L1 diamond constraint geometry places corners directly along coordinate axes.',
          },
          {
            question: 'What typically happens when the gradient descent learning rate eta exceeds 2 / L_max (curvature limit)?',
            options: [
              'Iterations oscillate with growing amplitude and diverge',
              'Model converges instantly in 1 step',
              'Bias vanishes without variance increase',
              'Regularization turns into L1',
            ],
            correctAnswer: 0,
            explanation: 'Steps overshoot the valley minimum repeatedly, magnifying loss.',
          },
          {
            question: 'Both training error AND validation error stay high (~35%). Your model suffers from:',
            options: ['High variance', 'High bias (underfitting)', 'Zero irreducible noise', 'Test leakage'],
            correctAnswer: 1,
            explanation: 'Poor performance even on the training set reflects insufficient representational capacity.',
          },
          {
            question: 'Why does feature normalization matter for gradient descent convergence?',
            options: [
              'It evens out elliptical loss contours so one learning rate works cleanly across features',
              'It changes the ground-truth targets',
              'It makes decision trees immune to overfitting',
              'It removes outliers statistically',
            ],
            correctAnswer: 0,
            explanation: 'Unscaled inputs create narrow canyons that cause SGD zig-zagging.',
          },
        ],
      },
      {
        id: 'seed_quiz_ml_02',
        title: 'Ensembles, Leakage & Imbalanced Metrics',
        questions: [
          {
            question: 'Random Forests primarily reduce model error by:',
            options: [
              'Reducing variance across decorrelated bagged trees',
              'Fitting sequential residuals like boosting',
              'Eliminating training labels',
              'Using exact linear hyperplanes',
            ],
            correctAnswer: 0,
            explanation: 'Averaging independent noisy trees leaves bias unchanged while slashing variance.',
          },
          {
            question: 'Which practice silently causes data leakage during cross-validation?',
            options: [
              'Computing StandardScaler mean/variance on the combined train+val dataset before splitting',
              'Fitting scaler inside each training fold separately',
              'Evaluating final model once on a held-out test set',
              'Stratifying target class splits',
            ],
            correctAnswer: 0,
            explanation: 'Validation statistics bleed into training transformations.',
          },
          {
            question: 'With 0.5% positive fraud events, which metric best tracks performance on the rare class?',
            options: [
              'Overall accuracy',
              'Precision-Recall curve / F1 score',
              'Mean squared feature weight',
              'Training throughput',
            ],
            correctAnswer: 1,
            explanation: 'PR curves focus directly on true positives among predicted and actual positives without inflating from abundant true negatives.',
          },
          {
            question: 'How does Gradient Boosting differ conceptually from Random Forest?',
            options: [
              'Boosting trains trees sequentially to fix previous errors; Random Forest builds independent trees in parallel',
              'Boosting uses unpruned deep trees only',
              'Random Forest cannot handle tabular data',
              'Boosting averages uniform bootstrap draws without weights',
            ],
            correctAnswer: 0,
            explanation: 'Boosting reduces bias iteratively via residual/gradient fitting.',
          },
          {
            question: 'Why does Random Forest sample a random subset of features at every split instead of considering all features?',
            options: [
              'To decorrelate trees so one dominant predictor does not make every tree identical',
              'To disable Gini impurity completely',
              'To speed up linear regression',
              'To boost training variance',
            ],
            correctAnswer: 0,
            explanation: 'Decorrelation maximizes the variance-reduction benefit of averaging.',
          },
        ],
      },
    ],
    trackTitle: 'Core ML Optimization & Ensembles',
    trackOverview: 'Progress from gradient descent stability to overfitting control, tree ensembles, and clean evaluation.',
    units: [
      {
        moduleTitle: 'Module 1: Optimization & Generalization',
        title: 'Gradient Descent, Condition Numbers & Regularization',
        estimatedMinutes: 25,
        learningObjectives: ['Tune step sizes and diagnose divergence', 'Compare L1 sparsity vs L2 shrinkage'],
        searchQueries: ['gradient descent learning rate divergence L1 L2'],
        generatedContent: {
          contentMarkdown:
            '## Balancing Step Dynamics & Capacity\n\nEffective training rests on two axes:\n\n1. **Optimization Geometry:** Poorly scaled features elongate contours into steep narrow ravines, forcing vanilla SGD to bounce sideways. Normalizing inputs + momentum/Adam stabilizes traversal.\n2. **Capacity Control:** Check `train_error` vs `val_error`. Large gaps mean variance — apply L2/L1 weight penalties, early stopping, or bagging.',
          subRecap: 'Diagnose optimization vs generalization independently before tweaking architectures.',
          microCheck: [
            {
              question: 'If train accuracy is 68% and val accuracy is 66%, what helps first?',
              options: [
                'Add expressive features / reduce regularization to lower bias',
                'Add stronger L2 weight decay',
                'Shrink training set size',
              ],
              correctAnswer: 0,
              explanation: 'Both errors are similarly high (underfitting/bias), so increasing capacity helps.',
              conceptTag: 'Bias vs variance diagnosis',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Optimization & Generalization',
        title: 'K-Fold Validation & Preventing Data Leakage',
        estimatedMinutes: 20,
        learningObjectives: ['Pipeline preprocessing inside folds strictly'],
        searchQueries: ['cross validation pipeline data leakage'],
      },
      {
        moduleTitle: 'Module 2: Tree Ensembles',
        title: 'Random Forests (Variance) vs Gradient Boosting (Bias)',
        estimatedMinutes: 25,
        learningObjectives: ['Explain feature subsampling vs residual boosting'],
        searchQueries: ['Random Forest vs Gradient Boosting'],
      },
      {
        moduleTitle: 'Module 2: Evaluation Rigor',
        title: 'Precision-Recall Tradeoffs on Imbalanced Targets',
        estimatedMinutes: 20,
        learningObjectives: ['Pick thresholds aligned to domain costs'],
        searchQueries: ['Precision Recall imbalanced threshold'],
      },
    ],
    assignments: [
      {
        title: 'Diagnosing Pipeline Leakage & Imbalanced Fraud Evaluation',
        prompt:
          'A junior engineer reports **99.4% accuracy** on a credit-card fraud detector (`0.2%` fraud rate) after scaling the full CSV with `StandardScaler()` before doing `train_test_split`, then training a single deep decision tree.\n\n1. Identify **three distinct methodological flaws** in their setup.\n2. Explain mathematically why scaling before splitting invalidates validation scores.\n3. Propose a leak-free CV pipeline, ensemble model choice, and decision metric suited for production fraud triage.',
        rubric: {
          difficulty: 'medium',
          assignmentType: 'case_study',
          estimatedMinutes: 35,
          focusTopics: ['Data leakage', 'Class imbalance metrics', 'Bagging vs boosting'],
          criteria: [
            'Flags accuracy paradox on 0.2% positives, preprocessing leakage, and high-variance unpruned tree',
            'Requires fold-isolated preprocessing pipeline + PR-AUC/F1/cost-weighted metrics',
            'Justifies Random Forest or tuned Gradient Boosted Trees over a single deep tree',
          ],
          sampleLengthHint: '250–380 words addressing all 3 questions',
        },
      },
      {
        title: 'Learning Rate Instability vs. Weight Decay Investigation',
        prompt:
          'During neural/linear training on unnormalized house prices (square footage `500–4000`, bedrooms `1–5`), training loss spikes to `NaN` within 12 iterations.\n\n1. Explain this explosion via Hessian eigenvalues / loss-surface conditioning.\n2. Contrast how **feature standardization** vs. simply lowering `eta` affects training speed.\n3. Explain what happens to feature coefficients if you add heavy L1 vs L2 penalties.',
        rubric: {
          difficulty: 'hard',
          assignmentType: 'analytical',
          estimatedMinutes: 30,
          focusTopics: ['Gradient conditioning', 'Step size stability', 'L1 vs L2 shrinkage'],
          criteria: [
            'Links massive scale mismatch across features to stretched curvature along sq-ft axis',
            'Contrasts isotropic contour speedups vs conservative tiny-step bottleneck',
            'Accurately explains L1 sparse zeroing vs L2 smooth scaling',
          ],
          sampleLengthHint: '220–340 words with clear reasoning',
        },
      },
    ],
  },
  {
    id: 'seed_course_alg_05',
    title: 'Data Structures, Graphs & Dynamic Programming',
    description:
      'Master priority queues, balanced trees, shortest-path graph algorithms, and dynamic programming state design.',
    inviteCode: 'CSALGO05',
    enrollDefaultUsers: true,
    materials: [
      {
        id: 'seed_mat_alg_01',
        name: 'Graph_Shortest_Paths_and_Heaps.txt',
        summary:
          'Covers binary heaps, Dijkstra non-negative greedy relaxation, Bellman-Ford negative cycles, and topological DAG ordering.',
        chunks: [
          {
            page: 1,
            content:
              'A binary min-heap supports O(log n) insertion and O(log n) extract-min using an implicit compact array where parent(i) = floor((i-1)/2). Dijkstra’s algorithm finds single-source shortest paths on graphs with non-negative edge weights in O((V + E) log V) using a min-priority queue. Once a vertex is popped with minimum tentative distance and all edges are non-negative, no future path through unvisited nodes can ever become shorter, sealing its distance permanently.',
          },
          {
            page: 2,
            content:
              'When edge weights can be negative, Dijkstra’s greedy invariant breaks. Instead, Bellman-Ford performs V - 1 full relaxation passes over all E edges in O(V · E) time. If a V-th pass still reduces any distance, the graph contains a reachable negative-weight cycle. In directed acyclic graphs (DAGs), relaxing vertices in topological sort order computes shortest (or longest) paths in linear O(V + E) time even with negative weights.',
          },
        ],
      },
      {
        id: 'seed_mat_alg_02',
        name: 'Dynamic_Programming_Patterns.txt',
        summary:
          'Teaches optimal substructure, overlapping subproblems, top-down memoization vs bottom-up tabulation, and knapsack transitions.',
        chunks: [
          {
            page: 1,
            content:
              'Dynamic programming (DP) applies when a problem exhibits overlapping subproblems and optimal substructure. Designing a recurrence requires defining exact state meaning dp[i] or dp[i][w], specifying the base cases, writing the recurrence relation over valid choices, and establishing evaluation order. Top-down memoization caches recursive calls lazily; bottom-up tabulation iterates iteratively and often permits rolling 1D space compression.',
          },
          {
            page: 2,
            content:
              'In 0/1 Knapsack, each item i can be taken at most once: dp[w] = max(dp[w], val[i] + dp[w - wt[i]]), iterated backward from W down to wt[i] so item i is never reused in the same row. Conversely, Unbounded Knapsack (coin change) iterates w forward so items can be selected repeatedly.',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_alg_01',
        title: 'Graph Algorithms & Priority Queues',
        questions: [
          {
            question: 'Why can Dijkstra produce wrong shortest paths when a graph contains negative edge weights?',
            options: [
              'A popped vertex marked final can still be improved later via a negative-weight shortcut',
              'Priority queues fail to sort negative integers',
              'Adjacency lists cannot store minus signs',
              'BFS automatically overrides Dijkstra',
            ],
            correctAnswer: 0,
            explanation:
              'Dijkstra relies on monotonic path-length non-decrease; negative edges break that monotonicity invariant.',
          },
          {
            question: 'How does Bellman-Ford detect a reachable negative-weight cycle?',
            options: [
              'Any edge still relaxes cleanly during the V-th pass after V - 1 passes completed',
              'Queue becomes empty after 1 pop',
              'Topological sort finds 0 indegree nodes',
              'All distances turn positive',
            ],
            correctAnswer: 0,
            explanation: 'Longest simple path has at most V - 1 edges; continuing improvement proves a cycle.',
          },
          {
            question: 'What is the time complexity of finding shortest paths in a weighted DAG with negative weights?',
            options: ['O(V + E) using topological relaxation', 'O(V^3)', 'O(2^V)', 'Impossible due to negative edges'],
            correctAnswer: 0,
            explanation: 'Linearizing along topological order ensures all predecessors settle before successors without cycles.',
          },
          {
            question: 'Building a binary heap bottom-up via Floyd’s heapify takes:',
            options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'],
            correctAnswer: 0,
            explanation: 'Most nodes sit near the bottom leaves and only sift down 0–2 levels, forming a convergent geometric series.',
          },
          {
            question: 'Which data structure supports BFS graph traversal cleanly?',
            options: ['FIFO Queue', 'LIFO Stack', 'Max-Heap', 'Disjoint Set'],
            correctAnswer: 0,
            explanation: 'FIFO queuing visits vertices strictly in increasing hop-distance layers.',
          },
        ],
      },
      {
        id: 'seed_quiz_alg_02',
        title: 'Dynamic Programming State Transitions',
        questions: [
          {
            question: 'When compressing 0/1 Knapsack to a single 1D array dp[0..W], capacity w must iterate:',
            options: [
              'Backward from W down to wt[i]',
              'Forward from 0 up to W',
              'In random order',
              'Only over even capacities',
            ],
            correctAnswer: 0,
            explanation: 'Reverse iteration reads dp[w - wt[i]] from the previous item row without overwriting it prematurely.',
          },
          {
            question: 'Which two properties qualify a problem cleanly for dynamic programming?',
            options: [
              'Optimal substructure and overlapping subproblems',
              'Disjoint subproblems and greedy monotonicity',
              'Zero base cases and circular dependencies',
              'Randomized hashing and negative cycles',
            ],
            correctAnswer: 0,
            explanation: 'Caching only helps when identical subproblems recur across branches.',
          },
          {
            question: 'Converting a bottom-up 2D table dp[n][m] where row i depends only on row i-1 allows:',
            options: [
              'Rolling 1D space optimization O(m)',
              'Automatic O(1) time complexity',
              'Elimination of base cases',
              'Parallel sorting in O(log n)',
            ],
            correctAnswer: 0,
            explanation: 'Keeping only current and previous rows (or in-place reverse scan) cuts memory from O(nm) to O(m).',
          },
          {
            question: 'Why does naive recursive Fibonacci take exponential time without memoization?',
            options: [
              'It recalculates identical states like fib(k) exponentially many times',
              'Stack frames overflow at n=5',
              'Integer addition takes O(n)',
              'Recursion cannot use base cases',
            ],
            correctAnswer: 0,
            explanation: 'Overlapping branches explode to ~phi^n calls instead of linear n.',
          },
          {
            question: 'Unlike 0/1 Knapsack, Unbounded Knapsack / Coin Change (ways or min coins) loops capacity:',
            options: ['Forward from wt[i] up to W', 'Backward strictly from W to 0', 'Across sorted strings', 'Via Dijkstra'],
            correctAnswer: 0,
            explanation: 'Forward updates let the current coin/item be reused multiple times within the target capacity.',
          },
        ],
      },
    ],
    trackTitle: 'Graphs, Heaps & DP Problem Solving',
    trackOverview: 'Master graph invariants, relaxation complexities, and systematic recurrence formulation.',
    units: [
      {
        moduleTitle: 'Module 1: Shortest Paths',
        title: 'Dijkstra Invariants vs. Bellman-Ford & DAGs',
        estimatedMinutes: 25,
        learningObjectives: ['Prove why non-negative weights anchor greedy popping', 'Detect negative cycles cleanly'],
        searchQueries: ['Dijkstra negative edge failure Bellman Ford'],
        generatedContent: {
          contentMarkdown:
            '## Choosing the Right Shortest-Path Algorithm\n\n- **Unweighted graph:** Plain BFS (`O(V + E)`).\n- **Non-negative weights:** Min-heap Dijkstra (`O((V + E) log V)`).\n- **DAG (any weights):** Topological sort + single pass (`O(V + E)`).\n- **General negative edges:** Bellman-Ford (`O(V · E)`) + V-th cycle check.',
          subRecap: 'Match graph constraints before coding so time complexity stays optimal.',
          microCheck: [
            {
              question: 'A directed acyclic graph has both positive and negative edge weights. Fastest exact algorithm?',
              options: ['Topological sort relaxation O(V + E)', 'Bellman-Ford O(VE)', 'Plain BFS'],
              correctAnswer: 0,
              explanation: 'Acyclic structure allows single-pass topological relaxation regardless of edge sign.',
              conceptTag: 'DAG shortest path',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Trees & Heaps',
        title: 'Binary Heaps, Floyd Heapify & Priority Operations',
        estimatedMinutes: 20,
        learningObjectives: ['Verify array indexing and linear heap construction'],
        searchQueries: ['Floyd heapify O(n) analysis'],
      },
      {
        moduleTitle: 'Module 2: Dynamic Programming',
        title: 'State Definition, Memoization & Tabulation Order',
        estimatedMinutes: 25,
        learningObjectives: ['Derive clean state invariants before coding'],
        searchQueries: ['DP state recurrence top-down bottom-up'],
      },
      {
        moduleTitle: 'Module 2: Dynamic Programming',
        title: '0/1 Knapsack vs Unbounded 1D Space Compression',
        estimatedMinutes: 25,
        learningObjectives: ['Explain forward vs backward inner loop direction'],
        searchQueries: ['0/1 knapsack backward 1D loop'],
      },
    ],
    assignments: [
      {
        title: 'Negative-Edge Counterexample & DP State Compression',
        prompt:
          'Complete both algorithmic derivations:\n\n1. Construct a small **4-vertex directed graph** with one negative edge (no negative cycles) where standard visited-marking **Dijkstra returns an incorrect distance**, and trace both Dijkstra and Bellman-Ford step by step.\n2. Write the recurrence and exact 1D loop direction for **0/1 Knapsack** vs. **Unbounded Coin Change**, explaining clearly why flipping the loop direction corrupts answers.',
        rubric: {
          difficulty: 'hard',
          assignmentType: 'problem_solving',
          estimatedMinutes: 40,
          focusTopics: ['Dijkstra invariant', 'Bellman-Ford trace', '1D DP loop order'],
          criteria: [
            'Provides valid concrete graph with vertices/weights clearly failing popped-greedy Dijkstra',
            'Traces Bellman-Ford settling true shortest path accurately',
            'Distinguishes backward 0/1 loop vs forward unbounded loop clearly',
          ],
          sampleLengthHint: '250–400 words with concrete vertex trace',
        },
      },
    ],
  },
  {
    id: 'seed_course_sys_06',
    title: 'Distributed Systems & Cloud Architecture',
    description:
      'Understand consensus (Raft), quorum replication, CAP/PACELC tradeoffs, sharding, and resilient API design.',
    inviteCode: 'SYS606DB',
    enrollDefaultUsers: false, // Left open in Explore Courses so students/guests can test "Enroll in Course"!
    materials: [
      {
        id: 'seed_mat_sys_01',
        name: 'Consensus_Raft_and_Quorums.txt',
        summary:
          'Explains leader election, log replication terms, quorum intersection (W + R > N), and split-brain prevention.',
        chunks: [
          {
            page: 1,
            content:
              'Distributed state machines replicate logs across nodes to survive hardware failures. In Raft, cluster time divides into monotonically increasing Terms. Every server sits in one of three states: Leader, Follower, or Candidate. Randomized election timeouts prevent symmetric split votes when a leader heartbeat expires. A candidate becomes leader only by collecting votes from a strict majority quorum (floor(N/2) + 1) whose logs are at least as up-to-date.',
          },
          {
            page: 2,
            content:
              'In leaderless quorum systems (like Dynamo-style stores) with N replicas, writing to W nodes and reading from R nodes guarantees overlap whenever W + R > N. Choosing W = N, R = 1 optimizes read latency at the cost of write unavailability if any replica goes offline; symmetric W = R = floor(N/2) + 1 balances fault tolerance.',
          },
        ],
      },
      {
        id: 'seed_mat_sys_02',
        name: 'CAP_Sharding_and_Resilience.txt',
        summary:
          'Clarifies CAP during network partitions, consistent hashing for shard rebalancing, idempotency keys, and circuit breakers.',
        chunks: [
          {
            page: 1,
            content:
              'During a network partition (P), a distributed data store must choose between Linearizable Consistency (CP — rejecting or blocking writes on the minority side) and High Availability (AP — accepting potentially stale or divergent writes). When networks are healthy, PACELC reminds engineers to trade off latency vs consistency even without partitions.',
          },
          {
            page: 2,
            content:
              'Consistent hashing maps both keys and nodes onto a conceptual hash ring with virtual nodes (vnodes). Adding or dropping one server only remaps O(K / N) keys rather than reshuffling the entire cache. On API edges, clients attach idempotency keys so retries across flaky networks never execute duplicate charges.',
          },
        ],
      },
    ],
    quizzes: [
      {
        id: 'seed_quiz_sys_01',
        title: 'Raft Consensus & Quorum Math',
        questions: [
          {
            question: 'With N = 5 replicas in a Raft cluster, how many total node failures can the cluster tolerate while electing a leader?',
            options: ['2 failures (quorum = 3)', '1 failure', '3 failures', '4 failures'],
            correctAnswer: 0,
            explanation: 'Strict majority of 5 is 3, leaving tolerance for up to 2 offline nodes.',
          },
          {
            question: 'How does Raft reduce repeated split-vote ties during simultaneous follower timeouts?',
            options: [
              'Randomized election timeouts across servers',
              'Rotating static IP priorities only',
              'Dropping terms on ties',
              'Requiring unanimous N votes',
            ],
            correctAnswer: 0,
            explanation: 'Staggered random timers make one candidate request and win quorum before others time out.',
          },
          {
            question: 'In a Dynamo-style store with N = 5, W = 3, R = 3, does a read always see the latest completed write?',
            options: [
              'Yes, because W + R = 6 > 5 guarantees at least one overlapping node',
              'No, W must equal 5',
              'Only if W = 1',
              'Only without network links',
            ],
            correctAnswer: 0,
            explanation: 'Pigeonhole principle guarantees at least W + R - N = 1 overlapping replica.',
          },
          {
            question: 'What happens if a network partition splits a 5-node Raft cluster into partitions of 2 nodes and 3 nodes?',
            options: [
              'Only the 3-node majority partition can elect a leader and commit entries',
              'Both sides elect independent leaders and diverge',
              'All 5 nodes shut down permanently',
              'The 2-node side resets term numbers to zero',
            ],
            correctAnswer: 0,
            explanation: 'Majority intersection prevents dual leaders (split-brain commits).',
          },
          {
            question: 'Why do consistent hashing rings assign multiple virtual nodes per physical server?',
            options: [
              'To smooth key distribution and avoid hot spots across heterogeneous servers',
              'To double storage consumption intentionally',
              'To eliminate hash collisions via linear scan',
              'To replace TCP heartbeats',
            ],
            correctAnswer: 0,
            explanation: 'Many vnodes keep variance of shard ownership small when servers join or fail.',
          },
        ],
      },
      {
        id: 'seed_quiz_sys_02',
        title: 'CAP, Idempotency & Sharding Tradeoffs',
        questions: [
          {
            question: 'Under CAP theorem, why can you not ignore "P" (Partitions) in multi-node systems?',
            options: [
              'Real networks experience packet loss/splits, forcing choice between C and A during partitions',
              'CPU caches always drop keys',
              'P stands for Primary key duplication',
              'Disk storage is volatile',
            ],
            correctAnswer: 0,
            explanation: 'Partitions are unavoidable faults in distributed networks, so designs pick CP or AP when splits happen.',
          },
          {
            question: 'What problem do idempotency keys solve on payment or booking endpoints?',
            options: [
              'Preventing duplicate state mutations when clients retry timed-out requests',
              'Compressing JSON payloads',
              'Encrypting TLS certificates',
              'Bypassing database indexes',
            ],
            correctAnswer: 0,
            explanation: 'The server caches the first result keyed by idempotency ID and replays it safely on retries.',
          },
          {
            question: 'Why is modulo hashing (hash(key) % N) problematic for distributed caches when scaling from N to N+1?',
            options: [
              'Almost all existing keys remap to different servers simultaneously, triggering a cache miss storm',
              'Modulo returns floating point numbers',
              'Memory leaks occur inside routers',
              'Clients lose DNS names',
            ],
            correctAnswer: 0,
            explanation: 'Consistent hashing limits remapping strictly to ~1/N keys.',
          },
          {
            question: 'What does an API Circuit Breaker do when a downstream dependency repeatedly times out?',
            options: [
              'Fails fast cleanly during recovery windows so caller threads do not pile up into cascading failure',
              'Retries in an infinite tight loop immediately',
              'Deletes the database replica',
              'Drops TLS handshakes',
            ],
            correctAnswer: 0,
            explanation: 'Opening the circuit preserves upstream capacity while giving downstream services breathing room.',
          },
          {
            question: 'Under PACELC, a CP database like Raft-backed etcd pays what tradeoff even when NO partition exists?',
            options: [
              'Higher write latency due to cross-node consensus round-trips vs eventual consistency',
              'Complete unavailability during normal operation',
              'Loss of durability on followers',
              'Zero read throughput',
            ],
            correctAnswer: 0,
            explanation: 'Replication before acknowledgment costs network RTT latency even in healthy networks.',
          },
        ],
      },
    ],
    trackTitle: 'Distributed Consensus & Scalable Systems',
    trackOverview: 'Master Raft split-brain safety, quorum intersection, consistent hashing, and resilient microservices.',
    units: [
      {
        moduleTitle: 'Module 1: Consensus & Replication',
        title: 'Raft Leader Election, Terms & Majority Quorums',
        estimatedMinutes: 25,
        learningObjectives: ['Explain split-brain safety and randomized election timers'],
        searchQueries: ['Raft leader election term split vote'],
        generatedContent: {
          contentMarkdown:
            '## Why Quorums Guarantee Safety\n\nWhenever a system requires `floor(N/2) + 1` votes to elect a leader or commit a log entry, any two majorities **must share at least one node**. That overlapping node rejects stale terms, guaranteeing split-brain never commits conflicting writes.',
          subRecap: 'Majority intersection anchors consistency across crashes and network splits.',
          microCheck: [
            {
              question: 'Minimum quorum size for a 7-node Raft cluster?',
              options: ['4 nodes', '3 nodes', '5 nodes'],
              correctAnswer: 0,
              explanation: 'floor(7/2) + 1 = 4.',
              conceptTag: 'Quorum calculation',
            },
          ],
        },
      },
      {
        moduleTitle: 'Module 1: Consensus & Replication',
        title: 'Leaderless Quorums (W + R > N) & Read Repair',
        estimatedMinutes: 20,
        learningObjectives: ['Tune W and R for read-heavy vs write-heavy workloads'],
        searchQueries: ['Dynamo W + R > N quorum'],
      },
      {
        moduleTitle: 'Module 2: Partitioning & Resilience',
        title: 'Consistent Hashing & Virtual Nodes',
        estimatedMinutes: 20,
        learningObjectives: ['Contrast mod-N caching vs consistent hash rings'],
        searchQueries: ['consistent hashing virtual nodes'],
      },
      {
        moduleTitle: 'Module 2: Partitioning & Resilience',
        title: 'Idempotency Keys, Retries & Circuit Breakers',
        estimatedMinutes: 20,
        learningObjectives: ['Stop retry storms and duplicate side effects cleanly'],
        searchQueries: ['idempotency circuit breaker backoff'],
      },
    ],
    assignments: [
      {
        title: 'Designing a Partition-Tolerant Checkout & Cache Tier',
        prompt:
          'You operate a global checkout service using a **3-node cache cluster** (`mod 3` hashing) and a **5-node Raft ledger**:\n\n1. Explain what happens during a **split partition of 2 vs 3 nodes** on the Raft ledger, including client behavior on both sides.\n2. When traffic surges require adding a 4th cache server, explain why `mod N` causes a thundering herd on the DB and how **consistent hashing with vnodes** mitigates it.\n3. Specify how **idempotency keys + exponential backoff with jitter** stop double-charging under timeouts.',
        rubric: {
          difficulty: 'medium',
          assignmentType: 'case_study',
          estimatedMinutes: 35,
          focusTopics: ['Raft split behavior', 'Consistent hashing', 'Idempotency & jitter'],
          criteria: [
            'States minority side (2 nodes) cannot elect or commit writes while 3-node side stays operational',
            'Quantifies key migration from O(K) remapping down to O(K/N)',
            'Connects idempotency cache + jittered backoff against synchronized retry spikes',
          ],
          sampleLengthHint: '260–400 words covering all 3 system areas',
        },
      },
    ],
  },
];
