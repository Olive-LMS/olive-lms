import type { Lesson, TranscriptCue, Unit } from './types'

/**
 * Units, in course order. Every unit releases immediately except the last
 * unit of PSY101, SOC101, MAT201, and PHY101 — each of those is gated behind
 * its own course's second-to-last unit, so the design's "one unit open, the
 * next locked" pattern has a fact to compute from rather than a stored flag.
 */
export const units: readonly Unit[] = [
  // PSY101 — Psychology 101
  { id: 'unit_psy101_1', courseId: 'crs_psy101', ordinal: 1, title: 'The History and Methods of Psychology', release: { kind: 'immediate' } },
  { id: 'unit_psy101_2', courseId: 'crs_psy101', ordinal: 2, title: 'Neuroscience', release: { kind: 'immediate' } },
  { id: 'unit_psy101_3', courseId: 'crs_psy101', ordinal: 3, title: 'Sensation and Perception', release: { kind: 'immediate' } },
  { id: 'unit_psy101_4', courseId: 'crs_psy101', ordinal: 4, title: 'Learning and Memory', release: { kind: 'immediate' } },
  { id: 'unit_psy101_5', courseId: 'crs_psy101', ordinal: 5, title: 'Development', release: { kind: 'immediate' } },
  { id: 'unit_psy101_6', courseId: 'crs_psy101', ordinal: 6, title: 'Early intervention in Psychotherapy', release: { kind: 'immediate' } },
  // The prototype gives this unit the same title as unit 6; here it gets its own.
  { id: 'unit_psy101_7', courseId: 'crs_psy101', ordinal: 7, title: 'Therapeutic Approaches and Outcomes', release: { kind: 'immediate' } },
  { id: 'unit_psy101_8', courseId: 'crs_psy101', ordinal: 8, title: 'Final Exam', release: { kind: 'afterUnit', unitId: 'unit_psy101_7' } },

  // SOC101 — Sociology 101
  { id: 'unit_soc101_1', courseId: 'crs_soc101', ordinal: 1, title: 'Classical Sociologists', release: { kind: 'immediate' } },
  { id: 'unit_soc101_2', courseId: 'crs_soc101', ordinal: 2, title: 'Culture & Society', release: { kind: 'immediate' } },
  { id: 'unit_soc101_3', courseId: 'crs_soc101', ordinal: 3, title: 'Inequality', release: { kind: 'immediate' } },
  { id: 'unit_soc101_4', courseId: 'crs_soc101', ordinal: 4, title: 'Social Movements', release: { kind: 'afterUnit', unitId: 'unit_soc101_3' } },

  // MAT201 — Mathematics
  { id: 'unit_mat201_1', courseId: 'crs_mat201', ordinal: 1, title: 'Vector spaces', release: { kind: 'immediate' } },
  { id: 'unit_mat201_2', courseId: 'crs_mat201', ordinal: 2, title: 'Matrix operations', release: { kind: 'immediate' } },
  { id: 'unit_mat201_3', courseId: 'crs_mat201', ordinal: 3, title: 'Eigenvalues', release: { kind: 'afterUnit', unitId: 'unit_mat201_2' } },

  // PHY101 — Physics 101
  { id: 'unit_phy101_1', courseId: 'crs_phy101', ordinal: 1, title: 'Kinematics', release: { kind: 'immediate' } },
  { id: 'unit_phy101_2', courseId: 'crs_phy101', ordinal: 2, title: "Newton's laws", release: { kind: 'afterUnit', unitId: 'unit_phy101_1' } },

  // PHI102 — Philosophy 102
  { id: 'unit_phi102_1', courseId: 'crs_phi102', ordinal: 1, title: 'Intro to Ethics', release: { kind: 'immediate' } },

  // POL101 — Political Science 101
  { id: 'unit_pol101_1', courseId: 'crs_pol101', ordinal: 1, title: 'What is politics?', release: { kind: 'immediate' } },
]

export const lessons: readonly Lesson[] = [
  // --- PSY101 unit 1: The History and Methods of Psychology (3) ---
  { id: 'lsn_psy101_1_1', unitId: 'unit_psy101_1', ordinal: 1, title: 'Wundt, Titchener, and the Birth of the Laboratory', subtitle: "Structuralism and psychology's first lab", kind: 'video', durationSeconds: 2100, required: true },
  { id: 'lsn_psy101_1_2', unitId: 'unit_psy101_1', ordinal: 2, title: 'William James and Functionalism', subtitle: "Psychology's American turn", kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_psy101_1_3', unitId: 'unit_psy101_1', ordinal: 3, title: 'Research Methods in Psychology', subtitle: 'Experiments, correlations, and case studies', kind: 'quiz', durationSeconds: 1200, required: true },

  // --- PSY101 unit 2: Neuroscience (3) ---
  { id: 'lsn_psy101_2_1', unitId: 'unit_psy101_2', ordinal: 1, title: 'The Neuron and Synaptic Transmission', subtitle: 'How a nerve cell fires and communicates', kind: 'video', durationSeconds: 1980, required: true },
  { id: 'lsn_psy101_2_2', unitId: 'unit_psy101_2', ordinal: 2, title: 'Mapping the Brain', subtitle: 'Lobes, hemispheres, and what they do', kind: 'reading', durationSeconds: 1620, required: true },
  { id: 'lsn_psy101_2_3', unitId: 'unit_psy101_2', ordinal: 3, title: 'Neurotransmitters and Behavior', subtitle: 'Dopamine, serotonin, and mood', kind: 'quiz', durationSeconds: 1080, required: true },

  // --- PSY101 unit 3: Sensation and Perception (3) ---
  { id: 'lsn_psy101_3_1', unitId: 'unit_psy101_3', ordinal: 1, title: 'How the Eye Builds an Image', subtitle: 'From retina to visual cortex', kind: 'video', durationSeconds: 2040, required: true },
  { id: 'lsn_psy101_3_2', unitId: 'unit_psy101_3', ordinal: 2, title: 'Gestalt Principles of Perception', subtitle: 'Why the mind groups what it sees', kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_psy101_3_3', unitId: 'unit_psy101_3', ordinal: 3, title: 'Sensory Adaptation and Illusion', subtitle: 'When perception gets it wrong', kind: 'quiz', durationSeconds: 1140, required: true },

  // --- PSY101 unit 4: Learning and Memory (2) ---
  { id: 'lsn_psy101_4_1', unitId: 'unit_psy101_4', ordinal: 1, title: 'Classical and Operant Conditioning', subtitle: 'Pavlov, Skinner, and reinforcement', kind: 'video', durationSeconds: 2220, required: true },
  { id: 'lsn_psy101_4_2', unitId: 'unit_psy101_4', ordinal: 2, title: 'Encoding, Storage, and Retrieval', subtitle: 'How memories are built, and lost', kind: 'quiz', durationSeconds: 1260, required: true },

  // --- PSY101 unit 5: Development (2) ---
  { id: 'lsn_psy101_5_1', unitId: 'unit_psy101_5', ordinal: 1, title: "Piaget's Stages of Cognitive Development", subtitle: 'How children come to understand the world', kind: 'video', durationSeconds: 1980, required: true },
  { id: 'lsn_psy101_5_2', unitId: 'unit_psy101_5', ordinal: 2, title: 'Attachment and Early Relationships', subtitle: 'Bowlby, Ainsworth, and the strange situation', kind: 'quiz', durationSeconds: 1140, required: true },

  // --- PSY101 unit 6: Early intervention in Psychotherapy (3) — the unit on screen ---
  { id: 'lsn_psy101_6_1', unitId: 'unit_psy101_6', ordinal: 1, title: 'Foundations of Early Intervention', subtitle: 'Freud, Adler, and the first clinics', kind: 'reading', durationSeconds: 1800, required: true },
  { id: 'lsn_psy101_6_2', unitId: 'unit_psy101_6', ordinal: 2, title: 'Introduction to Psychology', subtitle: 'Carl Jung and Psychoanalytics', kind: 'practice', durationSeconds: 4680, required: true },
  { id: 'lsn_psy101_6_3', unitId: 'unit_psy101_6', ordinal: 3, title: 'Reviewing Key Concepts', subtitle: 'Unit 6 quiz', kind: 'quiz', durationSeconds: 2340, required: true },

  // --- PSY101 unit 7: Therapeutic Approaches and Outcomes (3) ---
  { id: 'lsn_psy101_7_1', unitId: 'unit_psy101_7', ordinal: 1, title: 'Cognitive Behavioral Therapy', subtitle: 'Reframing thought patterns', kind: 'video', durationSeconds: 2100, required: true },
  { id: 'lsn_psy101_7_2', unitId: 'unit_psy101_7', ordinal: 2, title: 'Humanistic and Person-Centered Therapy', subtitle: 'Rogers on unconditional positive regard', kind: 'reading', durationSeconds: 1560, required: true },
  { id: 'lsn_psy101_7_3', unitId: 'unit_psy101_7', ordinal: 3, title: 'Measuring Treatment Outcomes', subtitle: 'Unit 7 quiz', kind: 'quiz', durationSeconds: 1200, required: true },

  // --- PSY101 unit 8: Final Exam (1) ---
  { id: 'lsn_psy101_8_1', unitId: 'unit_psy101_8', ordinal: 1, title: 'Comprehensive Final Assessment', subtitle: 'Covering all eight units', kind: 'quiz', durationSeconds: 5400, required: true },

  // --- SOC101 unit 1: Classical Sociologists (3) ---
  { id: 'lsn_soc101_1_1', unitId: 'unit_soc101_1', ordinal: 1, title: 'Durkheim and Social Facts', subtitle: 'What makes a fact social', kind: 'video', durationSeconds: 1980, required: true },
  { id: 'lsn_soc101_1_2', unitId: 'unit_soc101_1', ordinal: 2, title: 'Marx, Class, and Conflict', subtitle: 'The material basis of society', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_soc101_1_3', unitId: 'unit_soc101_1', ordinal: 3, title: 'Weber and the Iron Cage', subtitle: 'Rationalization and modern bureaucracy', kind: 'quiz', durationSeconds: 1080, required: true },

  // --- SOC101 unit 2: Culture & Society (3) ---
  { id: 'lsn_soc101_2_1', unitId: 'unit_soc101_2', ordinal: 1, title: 'Norms, Values, and Symbols', subtitle: 'The building blocks of culture', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_soc101_2_2', unitId: 'unit_soc101_2', ordinal: 2, title: 'Subcultures and Countercultures', subtitle: 'When groups push back', kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_soc101_2_3', unitId: 'unit_soc101_2', ordinal: 3, title: 'Cultural Relativism vs Ethnocentrism', subtitle: "Judging other ways of life", kind: 'quiz', durationSeconds: 1140, required: true },

  // --- SOC101 unit 3: Inequality (8) ---
  { id: 'lsn_soc101_3_1', unitId: 'unit_soc101_3', ordinal: 1, title: 'Defining Social Stratification', subtitle: 'Class, status, and power', kind: 'video', durationSeconds: 1920, required: true },
  { id: 'lsn_soc101_3_2', unitId: 'unit_soc101_3', ordinal: 2, title: 'Income and Wealth Inequality', subtitle: 'How the gap is measured', kind: 'reading', durationSeconds: 1560, required: true },
  { id: 'lsn_soc101_3_3', unitId: 'unit_soc101_3', ordinal: 3, title: 'Poverty and Social Mobility', subtitle: "Who moves, and who doesn't", kind: 'quiz', durationSeconds: 1200, required: true },
  { id: 'lsn_soc101_3_4', unitId: 'unit_soc101_3', ordinal: 4, title: 'Race and Ethnicity in Stratification', subtitle: 'Structural barriers and access', kind: 'video', durationSeconds: 2040, required: true },
  { id: 'lsn_soc101_3_5', unitId: 'unit_soc101_3', ordinal: 5, title: 'Gender and the Division of Labor', subtitle: 'Unpaid work and the wage gap', kind: 'reading', durationSeconds: 1680, required: true },
  { id: 'lsn_soc101_3_6', unitId: 'unit_soc101_3', ordinal: 6, title: 'Global Inequality', subtitle: 'Comparing nations, not just individuals', kind: 'video', durationSeconds: 2160, required: true },
  { id: 'lsn_soc101_3_7', unitId: 'unit_soc101_3', ordinal: 7, title: 'Theories of Inequality', subtitle: 'Functionalist, conflict, and interactionist views', kind: 'reading', durationSeconds: 1440, required: true },
  { id: 'lsn_soc101_3_8', unitId: 'unit_soc101_3', ordinal: 8, title: 'Reviewing Key Concepts', subtitle: 'Unit 3 quiz', kind: 'quiz', durationSeconds: 1320, required: true },

  // --- SOC101 unit 4: Social Movements (6) ---
  { id: 'lsn_soc101_4_1', unitId: 'unit_soc101_4', ordinal: 1, title: 'What Makes a Movement', subtitle: 'Grievance, resources, and opportunity', kind: 'video', durationSeconds: 1920, required: true },
  { id: 'lsn_soc101_4_2', unitId: 'unit_soc101_4', ordinal: 2, title: 'Civil Rights and Collective Action', subtitle: 'Organizing for change', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_soc101_4_3', unitId: 'unit_soc101_4', ordinal: 3, title: 'Framing and Mobilization', subtitle: 'How movements recruit and persuade', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_soc101_4_4', unitId: 'unit_soc101_4', ordinal: 4, title: 'Digital-Age Movements', subtitle: 'Hashtags, networks, and rapid mobilization', kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_soc101_4_5', unitId: 'unit_soc101_4', ordinal: 5, title: 'Countermovements and Backlash', subtitle: 'When resistance meets resistance', kind: 'video', durationSeconds: 1620, required: true },
  { id: 'lsn_soc101_4_6', unitId: 'unit_soc101_4', ordinal: 6, title: 'Reviewing Key Concepts', subtitle: 'Unit 4 quiz', kind: 'quiz', durationSeconds: 1380, required: true },

  // --- MAT201 unit 1: Vector spaces (5) ---
  { id: 'lsn_mat201_1_1', unitId: 'unit_mat201_1', ordinal: 1, title: 'Defining a Vector Space', subtitle: 'Axioms and closure', kind: 'video', durationSeconds: 1800, required: true },
  { id: 'lsn_mat201_1_2', unitId: 'unit_mat201_1', ordinal: 2, title: 'Subspaces and Span', subtitle: 'What a set of vectors can reach', kind: 'reading', durationSeconds: 1620, required: true },
  { id: 'lsn_mat201_1_3', unitId: 'unit_mat201_1', ordinal: 3, title: 'Linear Independence', subtitle: 'When no vector in the set is redundant', kind: 'practice', durationSeconds: 2100, required: true },
  { id: 'lsn_mat201_1_4', unitId: 'unit_mat201_1', ordinal: 4, title: 'Basis and Dimension', subtitle: 'The smallest spanning set', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_mat201_1_5', unitId: 'unit_mat201_1', ordinal: 5, title: 'Reviewing Key Concepts', subtitle: 'Unit 1 quiz', kind: 'quiz', durationSeconds: 1200, required: true },

  // --- MAT201 unit 2: Matrix operations (10) ---
  { id: 'lsn_mat201_2_1', unitId: 'unit_mat201_2', ordinal: 1, title: 'Matrix Addition and Scalar Multiplication', subtitle: 'The basic operations', kind: 'video', durationSeconds: 1560, required: true },
  { id: 'lsn_mat201_2_2', unitId: 'unit_mat201_2', ordinal: 2, title: 'Matrix Multiplication', subtitle: 'Rows meet columns', kind: 'practice', durationSeconds: 1980, required: true },
  { id: 'lsn_mat201_2_3', unitId: 'unit_mat201_2', ordinal: 3, title: 'The Identity and Inverse Matrix', subtitle: 'Undoing a transformation', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_mat201_2_4', unitId: 'unit_mat201_2', ordinal: 4, title: 'Determinants', subtitle: 'A single number that says a lot', kind: 'video', durationSeconds: 2040, required: true },
  { id: 'lsn_mat201_2_5', unitId: 'unit_mat201_2', ordinal: 5, title: 'Row Reduction and Echelon Form', subtitle: 'Solving systems by elimination', kind: 'practice', durationSeconds: 2220, required: true },
  { id: 'lsn_mat201_2_6', unitId: 'unit_mat201_2', ordinal: 6, title: 'Elementary Matrices', subtitle: 'Row operations as matrix products', kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_mat201_2_7', unitId: 'unit_mat201_2', ordinal: 7, title: 'Rank and Nullity', subtitle: 'What a matrix can, and cannot, do', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_mat201_2_8', unitId: 'unit_mat201_2', ordinal: 8, title: 'LU Decomposition', subtitle: 'Factoring a matrix for faster solving', kind: 'practice', durationSeconds: 2100, required: true },
  { id: 'lsn_mat201_2_9', unitId: 'unit_mat201_2', ordinal: 9, title: 'Matrix Transformations', subtitle: 'Matrices as functions on space', kind: 'reading', durationSeconds: 1620, required: true },
  { id: 'lsn_mat201_2_10', unitId: 'unit_mat201_2', ordinal: 10, title: 'Reviewing Key Concepts', subtitle: 'Unit 2 quiz', kind: 'quiz', durationSeconds: 1380, required: true },

  // --- MAT201 unit 3: Eigenvalues (10) ---
  { id: 'lsn_mat201_3_1', unitId: 'unit_mat201_3', ordinal: 1, title: 'Eigenvalues and Eigenvectors Defined', subtitle: 'Directions a matrix does not turn', kind: 'video', durationSeconds: 1920, required: true },
  { id: 'lsn_mat201_3_2', unitId: 'unit_mat201_3', ordinal: 2, title: 'The Characteristic Polynomial', subtitle: 'Finding eigenvalues algebraically', kind: 'practice', durationSeconds: 2040, required: true },
  { id: 'lsn_mat201_3_3', unitId: 'unit_mat201_3', ordinal: 3, title: 'Eigenspaces', subtitle: "Every eigenvalue's own subspace", kind: 'reading', durationSeconds: 1680, required: true },
  { id: 'lsn_mat201_3_4', unitId: 'unit_mat201_3', ordinal: 4, title: 'Diagonalization', subtitle: 'Rewriting a matrix in its own basis', kind: 'video', durationSeconds: 2160, required: true },
  { id: 'lsn_mat201_3_5', unitId: 'unit_mat201_3', ordinal: 5, title: 'When a Matrix Cannot Be Diagonalized', subtitle: 'Defective matrices and generalized eigenvectors', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_mat201_3_6', unitId: 'unit_mat201_3', ordinal: 6, title: 'Symmetric Matrices and Orthogonality', subtitle: 'The spectral theorem', kind: 'video', durationSeconds: 2040, required: true },
  { id: 'lsn_mat201_3_7', unitId: 'unit_mat201_3', ordinal: 7, title: 'Eigenvalues of Special Matrices', subtitle: 'Triangular, orthogonal, and projection matrices', kind: 'practice', durationSeconds: 1860, required: true },
  { id: 'lsn_mat201_3_8', unitId: 'unit_mat201_3', ordinal: 8, title: 'Applications: Markov Chains', subtitle: 'Steady states as eigenvectors', kind: 'video', durationSeconds: 2100, required: true },
  { id: 'lsn_mat201_3_9', unitId: 'unit_mat201_3', ordinal: 9, title: 'Applications: Principal Component Analysis', subtitle: 'Eigenvectors that explain variance', kind: 'reading', durationSeconds: 1980, required: true },
  { id: 'lsn_mat201_3_10', unitId: 'unit_mat201_3', ordinal: 10, title: 'Reviewing Key Concepts', subtitle: 'Unit 3 quiz', kind: 'quiz', durationSeconds: 1440, required: true },

  // --- PHY101 unit 1: Kinematics (15) ---
  { id: 'lsn_phy101_1_1', unitId: 'unit_phy101_1', ordinal: 1, title: 'Position, Displacement, and Distance', subtitle: 'Describing where something is', kind: 'video', durationSeconds: 1560, required: true },
  { id: 'lsn_phy101_1_2', unitId: 'unit_phy101_1', ordinal: 2, title: 'Velocity and Speed', subtitle: 'How fast, and in what direction', kind: 'reading', durationSeconds: 1440, required: true },
  { id: 'lsn_phy101_1_3', unitId: 'unit_phy101_1', ordinal: 3, title: 'Acceleration', subtitle: 'The rate at which velocity changes', kind: 'video', durationSeconds: 1620, required: true },
  { id: 'lsn_phy101_1_4', unitId: 'unit_phy101_1', ordinal: 4, title: 'Motion Graphs', subtitle: 'Reading position, velocity, and acceleration over time', kind: 'practice', durationSeconds: 1980, required: true },
  { id: 'lsn_phy101_1_5', unitId: 'unit_phy101_1', ordinal: 5, title: 'The Kinematic Equations', subtitle: 'Four equations for constant acceleration', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_phy101_1_6', unitId: 'unit_phy101_1', ordinal: 6, title: 'Free Fall', subtitle: 'Motion under gravity alone', kind: 'video', durationSeconds: 1620, required: true },
  { id: 'lsn_phy101_1_7', unitId: 'unit_phy101_1', ordinal: 7, title: 'Projectile Motion', subtitle: "Splitting motion into horizontal and vertical parts", kind: 'practice', durationSeconds: 2100, required: true },
  { id: 'lsn_phy101_1_8', unitId: 'unit_phy101_1', ordinal: 8, title: 'Relative Motion', subtitle: 'Velocity depends on who is watching', kind: 'reading', durationSeconds: 1500, required: true },
  { id: 'lsn_phy101_1_9', unitId: 'unit_phy101_1', ordinal: 9, title: 'Vectors in Two Dimensions', subtitle: "Adding motion that isn't in a line", kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_phy101_1_10', unitId: 'unit_phy101_1', ordinal: 10, title: 'Circular Motion', subtitle: 'Constant speed, changing direction', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_phy101_1_11', unitId: 'unit_phy101_1', ordinal: 11, title: 'Uniform Circular Motion and Centripetal Acceleration', subtitle: 'Why turning counts as accelerating', kind: 'video', durationSeconds: 1980, required: true },
  { id: 'lsn_phy101_1_12', unitId: 'unit_phy101_1', ordinal: 12, title: 'Solving Kinematics Problems', subtitle: 'Worked examples from motion graphs', kind: 'practice', durationSeconds: 2220, required: true },
  { id: 'lsn_phy101_1_13', unitId: 'unit_phy101_1', ordinal: 13, title: 'Instantaneous vs Average Quantities', subtitle: 'What a speedometer actually shows', kind: 'reading', durationSeconds: 1560, required: true },
  { id: 'lsn_phy101_1_14', unitId: 'unit_phy101_1', ordinal: 14, title: 'Common Kinematics Misconceptions', subtitle: 'Where intuition gets it wrong', kind: 'video', durationSeconds: 1680, required: true },
  { id: 'lsn_phy101_1_15', unitId: 'unit_phy101_1', ordinal: 15, title: 'Reviewing Key Concepts', subtitle: 'Unit 1 quiz', kind: 'quiz', durationSeconds: 1500, required: true },

  // --- PHY101 unit 2: Newton's laws (10) ---
  { id: 'lsn_phy101_2_1', unitId: 'unit_phy101_2', ordinal: 1, title: "Newton's First Law", subtitle: 'Inertia and the absence of force', kind: 'video', durationSeconds: 1620, required: true },
  { id: 'lsn_phy101_2_2', unitId: 'unit_phy101_2', ordinal: 2, title: "Newton's Second Law", subtitle: 'Force, mass, and acceleration', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_phy101_2_3', unitId: 'unit_phy101_2', ordinal: 3, title: "Newton's Third Law", subtitle: 'Every action, its reaction', kind: 'video', durationSeconds: 1560, required: true },
  { id: 'lsn_phy101_2_4', unitId: 'unit_phy101_2', ordinal: 4, title: 'Free-Body Diagrams', subtitle: 'Drawing every force acting on an object', kind: 'practice', durationSeconds: 2040, required: true },
  { id: 'lsn_phy101_2_5', unitId: 'unit_phy101_2', ordinal: 5, title: 'Friction', subtitle: 'Static and kinetic resistance to motion', kind: 'reading', durationSeconds: 1680, required: true },
  { id: 'lsn_phy101_2_6', unitId: 'unit_phy101_2', ordinal: 6, title: 'Tension and Pulleys', subtitle: 'Forces transmitted through a rope', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_phy101_2_7', unitId: 'unit_phy101_2', ordinal: 7, title: 'Inclined Planes', subtitle: 'Splitting gravity along a slope', kind: 'practice', durationSeconds: 2100, required: true },
  { id: 'lsn_phy101_2_8', unitId: 'unit_phy101_2', ordinal: 8, title: "Circular Motion and Newton's Laws", subtitle: 'What supplies the centripetal force', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_phy101_2_9', unitId: 'unit_phy101_2', ordinal: 9, title: 'Systems of Connected Objects', subtitle: 'Solving for two bodies at once', kind: 'video', durationSeconds: 1980, required: true },
  { id: 'lsn_phy101_2_10', unitId: 'unit_phy101_2', ordinal: 10, title: 'Reviewing Key Concepts', subtitle: 'Unit 2 quiz', kind: 'quiz', durationSeconds: 1440, required: true },

  // --- PHI102 unit 1: Intro to Ethics (4) ---
  { id: 'lsn_phi102_1_1', unitId: 'unit_phi102_1', ordinal: 1, title: 'What Makes an Action Right?', subtitle: 'The central question of ethics', kind: 'video', durationSeconds: 1740, required: true },
  { id: 'lsn_phi102_1_2', unitId: 'unit_phi102_1', ordinal: 2, title: 'Consequentialism and Utilitarianism', subtitle: 'Judging actions by their outcomes', kind: 'reading', durationSeconds: 1620, required: true },
  { id: 'lsn_phi102_1_3', unitId: 'unit_phi102_1', ordinal: 3, title: 'Deontology and Duty', subtitle: 'Kant on acting from principle', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_phi102_1_4', unitId: 'unit_phi102_1', ordinal: 4, title: 'Virtue Ethics', subtitle: 'Aristotle on character over rules', kind: 'quiz', durationSeconds: 1500, required: true },

  // --- POL101 unit 1: What is politics? (4) ---
  { id: 'lsn_pol101_1_1', unitId: 'unit_pol101_1', ordinal: 1, title: 'Defining Politics and Power', subtitle: 'Who gets what, when, and how', kind: 'video', durationSeconds: 1680, required: true },
  { id: 'lsn_pol101_1_2', unitId: 'unit_pol101_1', ordinal: 2, title: 'The State and Sovereignty', subtitle: 'What makes an authority legitimate', kind: 'reading', durationSeconds: 1740, required: true },
  { id: 'lsn_pol101_1_3', unitId: 'unit_pol101_1', ordinal: 3, title: 'Democracy and Its Alternatives', subtitle: 'Comparing systems of government', kind: 'video', durationSeconds: 1860, required: true },
  { id: 'lsn_pol101_1_4', unitId: 'unit_pol101_1', ordinal: 4, title: 'Reviewing Key Concepts', subtitle: 'Unit 1 quiz', kind: 'quiz', durationSeconds: 1440, required: true },
]

/** Transcript for the lesson the design shows on the lesson screen. */
export const transcriptCues: readonly TranscriptCue[] = [
  {
    id: 'cue_psy101_6_2_1',
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 12,
    text: "Carl Jung began as Freud's closest collaborator before breaking with him over the nature of the unconscious mind.",
  },
  {
    id: 'cue_psy101_6_2_2',
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 34,
    text: 'Where Freud saw repressed personal drives, Jung proposed a collective unconscious shared across all of humanity.',
  },
  {
    id: 'cue_psy101_6_2_3',
    lessonId: 'lsn_psy101_6_2',
    atSeconds: 62,
    text: 'Archetypes, Jung argued, are inherited patterns that surface in myth, dream, and religious symbol across every culture.',
  },
]
