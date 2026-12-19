import {
  ActivityItem,
  AssessmentQuestion,
  AssessmentQuestionType,
  GenerationConfig,
  LearningMaterialItem,
  MCQQuestion,
  MaterialSection,
} from '../types/content';
import { BloomTaxonomyLevel } from '../types/course';

// Academic Question Bank for Realistic Domain-Specific Mock Generation
interface QuestionTemplate {
  topicKeywords: string[];
  courseKeywords: string[];
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  bloomLevel: BloomTaxonomyLevel;
  difficulty: 'easy' | 'medium' | 'hard';
}

const ACADEMIC_MCQ_BANK: QuestionTemplate[] = [
  // Database / CS301
  {
    topicKeywords: ['acid', 'transaction', 'concurrency'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'In transactional database management, which ACID property ensures that all operations within a unit of work are completed successfully, or else the entire transaction is rolled back with no partial effects recorded?',
    options: [
      'Atomicity',
      'Consistency',
      'Isolation',
      'Durability',
    ],
    correctAnswer: 0,
    explanation: 'Atomicity ensures the "all-or-nothing" rule of transactions, meaning incomplete operations are entirely undone in case of failure.',
    bloomLevel: 'Understand',
    difficulty: 'easy',
  },
  {
    topicKeywords: ['normalization', 'normal form', 'bcnf', '3nf'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'A relation R(A, B, C, D) has functional dependencies {A -> B, B -> C, C -> D}. What is the highest normal form satisfied by relation R with candidate key {A}?',
    options: [
      'First Normal Form (1NF)',
      'Second Normal Form (2NF)',
      'Third Normal Form (3NF)',
      'Boyce-Codd Normal Form (BCNF)',
    ],
    correctAnswer: 1,
    explanation: 'R satisfies 2NF because there are no partial dependencies on key A, but fails 3NF due to the transitive dependency A -> B -> C -> D.',
    bloomLevel: 'Analyze',
    difficulty: 'hard',
  },
  {
    topicKeywords: ['sql', 'query', 'join', 'group by'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'Given an employee table EMP(emp_id, dept_id, salary), which SQL clause filters groups of departments having an average salary strictly greater than 75,000?',
    options: [
      'WHERE AVG(salary) > 75000',
      'HAVING AVG(salary) > 75000',
      'GROUP BY AVG(salary) > 75000',
      'ORDER BY salary > 75000',
    ],
    correctAnswer: 1,
    explanation: 'The HAVING clause filters aggregate group results created by GROUP BY, whereas WHERE applies row-level filtration before grouping.',
    bloomLevel: 'Apply',
    difficulty: 'medium',
  },
  {
    topicKeywords: ['relational algebra', 'operators', 'join'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'Which fundamental relational algebra operation is equivalent to a Cartesian Product followed by a Selection condition comparing matching attribute names?',
    options: [
      'Theta Join',
      'Natural Join',
      'Semi Join',
      'Division Operator',
    ],
    correctAnswer: 1,
    explanation: 'A Natural Join (⋈) projects common attributes from a Cartesian product where identical attribute names have equal values, eliminating duplicate columns.',
    bloomLevel: 'Understand',
    difficulty: 'medium',
  },
  {
    topicKeywords: ['index', 'b-tree', 'b+ tree', 'indexing'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'Why are B+ Trees predominantly preferred over standard B-Trees for database file indexing and range queries?',
    options: [
      'Leaf nodes contain all data pointers and are sequentially linked with next-pointers, speeding up range traversals.',
      'Internal nodes hold larger data records, minimizing disk head movement.',
      'B+ Trees have fewer children per node, reducing tree depth on disk.',
      'B+ Trees avoid balanced height constraints during concurrent insertions.',
    ],
    correctAnswer: 0,
    explanation: 'In B+ Trees, all actual data records/pointers reside in leaf nodes, which are linked together horizontally, enabling O(log N) search plus sequential O(K) range scans.',
    bloomLevel: 'Evaluate',
    difficulty: 'hard',
  },
  {
    topicKeywords: ['concurrency', 'locking', 'deadlock', '2pl'],
    courseKeywords: ['database', 'dbms', 'cs301', 'sql'],
    question: 'Under Rigorous Two-Phase Locking (Rigorous 2PL), when are exclusive and shared locks released by a transaction?',
    options: [
      'Immediately after the respective data item is written to disk',
      'At the start of the shrinking phase',
      'Only after the transaction has fully committed or aborted',
      'When the lock manager detects a potential cycle in the wait-for graph',
    ],
    correctAnswer: 2,
    explanation: 'Rigorous 2PL requires all locks (both shared and exclusive) to be held until the transaction terminates, ensuring strict serializability without cascading rollbacks.',
    bloomLevel: 'Apply',
    difficulty: 'hard',
  },
  {
    topicKeywords: ['keys', 'primary key', 'foreign key'],
    courseKeywords: ['database', 'dbms', 'cs301'],
    question: 'Which constraint enforces referential integrity between two relational tables?',
    options: [
      'Candidate Key constraint',
      'Foreign Key constraint',
      'Check constraint',
      'Unique Not-Null index',
    ],
    correctAnswer: 1,
    explanation: 'A foreign key constraint ensures that values in a child table correspond to a valid primary or unique key in the parent table.',
    bloomLevel: 'Remember',
    difficulty: 'easy',
  },
  // Operating Systems / Systems Engineering
  {
    topicKeywords: ['process', 'scheduling', 'cpu', 'scheduling algorithms'],
    courseKeywords: ['operating systems', 'os', 'cs402'],
    question: 'Consider 3 processes with burst times P1: 8ms, P2: 4ms, P3: 2ms arriving at time t=0. What is the average waiting time under Shortest Job First (SJF) non-preemptive scheduling?',
    options: [
      '2.67 ms',
      '3.33 ms',
      '4.00 ms',
      '5.50 ms',
    ],
    correctAnswer: 0,
    explanation: 'Execution order is P3 (waiting: 0), P2 (waiting: 2), P1 (waiting: 6). Average waiting time = (0 + 2 + 6) / 3 = 8 / 3 = 2.67 ms.',
    bloomLevel: 'Apply',
    difficulty: 'medium',
  },
  {
    topicKeywords: ['deadlock', 'banker', 'safety'],
    courseKeywords: ['operating systems', 'os', 'cs402'],
    question: 'Which of the following is NOT one of the four Coffman conditions necessary for a deadlock to arise?',
    options: [
      'Mutual Exclusion',
      'Hold and Wait',
      'Preemptive Resource Reallocation',
      'Circular Wait',
    ],
    correctAnswer: 2,
    explanation: 'The condition is "No Preemption" (resources cannot be forcibly confiscated), NOT preemptive reallocation.',
    bloomLevel: 'Remember',
    difficulty: 'easy',
  },
  {
    topicKeywords: ['paging', 'virtual memory', 'tlb'],
    courseKeywords: ['operating systems', 'os', 'cs402'],
    question: 'If memory access time is 100ns and TLB lookup takes 20ns with an 85% hit ratio, what is the effective memory access time (EMAT) assuming single-level page tables?',
    options: [
      '120 ns',
      '135 ns',
      '150 ns',
      '185 ns',
    ],
    correctAnswer: 1,
    explanation: 'EMAT = Hit ratio * (TLB + Mem) + (1 - Hit ratio) * (TLB + 2*Mem) = 0.85 * (120) + 0.15 * (220) = 102 + 33 = 135 ns.',
    bloomLevel: 'Apply',
    difficulty: 'hard',
  },
  // Computer Networks
  {
    topicKeywords: ['tcp', 'handshake', 'transport'],
    courseKeywords: ['network', 'networks', 'cs503'],
    question: 'During the TCP three-way handshake establishing a connection between client C and server S, which flag sequence is transmitted?',
    options: [
      'C -> S: SYN; S -> C: SYN-ACK; C -> S: ACK',
      'C -> S: ACK; S -> C: SYN; C -> S: SYN-ACK',
      'C -> S: FIN; S -> C: ACK; C -> S: FIN-ACK',
      'C -> S: PSH; S -> C: ACK; C -> S: PSH-ACK',
    ],
    correctAnswer: 0,
    explanation: 'TCP connection establishment strictly follows SYN (client initiates), SYN-ACK (server acknowledges and syncs), followed by ACK from the client.',
    bloomLevel: 'Understand',
    difficulty: 'easy',
  },
  {
    topicKeywords: ['subnetting', 'ip', 'cidr', 'routing'],
    courseKeywords: ['network', 'networks', 'cs503'],
    question: 'A network administrator is assigned IP block 192.168.10.0/26. What is the maximum number of usable host addresses in this subnet, and what is the broadcast address?',
    options: [
      '62 hosts, broadcast: 192.168.10.63',
      '64 hosts, broadcast: 192.168.10.64',
      '30 hosts, broadcast: 192.168.10.31',
      '126 hosts, broadcast: 192.168.10.127',
    ],
    correctAnswer: 0,
    explanation: 'A /26 mask leaves 32 - 26 = 6 host bits (2^6 = 64 total addresses). Subtracting network and broadcast yields 62 usable hosts. Range is .0 to .63 (broadcast).',
    bloomLevel: 'Apply',
    difficulty: 'medium',
  },
  // Algorithms & Data Structures
  {
    topicKeywords: ['complexity', 'sorting', 'quicksort', 'big o'],
    courseKeywords: ['algorithm', 'algorithms', 'data structures', 'cs201'],
    question: 'What is the worst-case time complexity of standard QuickSort with first element as pivot, and when does it typically occur?',
    options: [
      'O(N log N) when the array is randomly shuffled',
      'O(N^2) when the input array is already sorted or in reverse order',
      'O(N) when all elements are identical',
      'O(log N) when partitioning divides the array equally',
    ],
    correctAnswer: 1,
    explanation: 'When the array is already sorted, picking the first element creates an unbalanced partition of sizes 0 and N-1 at every recursive step, causing O(N^2) operations.',
    bloomLevel: 'Analyze',
    difficulty: 'medium',
  },
  {
    topicKeywords: ['graph', 'dijkstra', 'shortest path'],
    courseKeywords: ['algorithm', 'algorithms', 'data structures'],
    question: 'Under what fundamental graph condition does Dijkstra’s shortest path algorithm fail to produce mathematically correct results?',
    options: [
      'When the graph contains undirected cycle loops',
      'When the graph contains edges with negative weight values',
      'When the vertex count exceeds 1,000 nodes',
      'When multiple shortest paths have identical weights',
    ],
    correctAnswer: 1,
    explanation: 'Dijkstra greedily assumes that adding positive edge weights will never decrease a path length; negative weights break this greedy invariant.',
    bloomLevel: 'Understand',
    difficulty: 'easy',
  },
];

export class ContentGenerationService {
  private delay(ms: number = 200): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generates realistic Multiple Choice Questions based on provided academic context & configuration.
   */
  async generateMCQs(config: GenerationConfig): Promise<MCQQuestion[]> {
    await this.delay(350);

    const questionCount = config.mcqConfig?.questionCount || 5;
    const optionsCount = config.mcqConfig?.optionsCount || 4;
    const includeExplanation = config.mcqConfig?.includeExplanation ?? true;
    const targetDifficulty = config.difficulty;
    const targetBloom = config.bloomLevel;

    // Filter relevant domain questions matching keywords
    const searchTerms = [
      config.courseCode.toLowerCase(),
      config.courseTitle.toLowerCase(),
      (config.unitTitle || '').toLowerCase(),
      (config.topicTitle || '').toLowerCase(),
    ];

    const matched = ACADEMIC_MCQ_BANK.filter(q => {
      const courseMatch = q.courseKeywords.some(ck => searchTerms.some(st => st.includes(ck)));
      const topicMatch = q.topicKeywords.some(tk => searchTerms.some(st => st.includes(tk)));
      return courseMatch || topicMatch;
    });

    const candidatePool = matched.length >= 3 ? matched : ACADEMIC_MCQ_BANK;

    const questions: MCQQuestion[] = [];
    const usedIndices = new Set<number>();

    for (let i = 0; i < questionCount; i++) {
      let candidate: QuestionTemplate;

      if (i < candidatePool.length && !usedIndices.has(i % candidatePool.length)) {
        candidate = candidatePool[i % candidatePool.length];
        usedIndices.add(i % candidatePool.length);
      } else {
        // Synthesize dynamic contextual question based on course/topic
        const base = candidatePool[i % candidatePool.length];
        candidate = this.synthesizeVariantQuestion(base, config, i + 1);
      }

      // Adjust options count if needed (3, 4, or 5)
      let adjustedOptions = [...candidate.options];
      let correctIdx = candidate.correctAnswer;

      if (optionsCount === 3) {
        if (correctIdx >= 3) {
          const correctOpt = adjustedOptions[correctIdx];
          adjustedOptions[0] = correctOpt;
          correctIdx = 0;
        }
        adjustedOptions = adjustedOptions.slice(0, 3);
      } else if (optionsCount === 5) {
        if (adjustedOptions.length === 4) {
          adjustedOptions.push('None of the above statements are correct under all boundary conditions.');
        } else if (adjustedOptions.length < 5) {
          while (adjustedOptions.length < 5) {
            adjustedOptions.push(`Contextual alternative choice ${adjustedOptions.length + 1}`);
          }
        } else if (adjustedOptions.length > 5) {
          adjustedOptions = adjustedOptions.slice(0, 5);
        }
      } else {
        // Standard 4 options
        if (adjustedOptions.length > 4) {
          if (correctIdx >= 4) {
            adjustedOptions[0] = adjustedOptions[correctIdx];
            correctIdx = 0;
          }
          adjustedOptions = adjustedOptions.slice(0, 4);
        }
      }
      correctIdx = Math.max(0, Math.min(correctIdx, adjustedOptions.length - 1));

      questions.push({
        id: `mcq_${Date.now()}_${i + 1}_${Math.random().toString(36).substring(2, 7)}`,
        question: candidate.question,
        options: adjustedOptions,
        correctAnswer: correctIdx,
        explanation: includeExplanation ? candidate.explanation : '',
        difficulty: targetDifficulty === 'mixed' ? candidate.difficulty : (targetDifficulty as any) || candidate.difficulty,
        bloomLevel: targetBloom || candidate.bloomLevel,
        marks: 1,
      });
    }

    return questions;
  }

  /**
   * Generates a replacement MCQ question for single-question regeneration.
   */
  async regenerateMCQQuestion(
    existing: MCQQuestion,
    config: GenerationConfig
  ): Promise<MCQQuestion> {
    await this.delay(300);

    const pool = ACADEMIC_MCQ_BANK.filter(q => q.question !== existing.question);
    const randomPick = pool[Math.floor(Math.random() * pool.length)];

    const synthesized = this.synthesizeVariantQuestion(randomPick, config, Math.floor(Math.random() * 50) + 1);

    const optionsCount = existing.options?.length || 4;
    let adjustedOptions = [...synthesized.options];
    let correctIdx = synthesized.correctAnswer;

    if (optionsCount === 3) {
      if (correctIdx >= 3) {
        const correctOpt = adjustedOptions[correctIdx];
        adjustedOptions[0] = correctOpt;
        correctIdx = 0;
      }
      adjustedOptions = adjustedOptions.slice(0, 3);
    } else if (optionsCount === 5) {
      if (adjustedOptions.length === 4) {
        adjustedOptions.push('Both option A and option B are valid depending on configuration.');
      } else if (adjustedOptions.length < 5) {
        while (adjustedOptions.length < 5) {
          adjustedOptions.push(`Contextual alternative choice ${adjustedOptions.length + 1}`);
        }
      } else if (adjustedOptions.length > 5) {
        adjustedOptions = adjustedOptions.slice(0, 5);
      }
    } else {
      if (adjustedOptions.length > 4) {
        if (correctIdx >= 4) {
          adjustedOptions[0] = adjustedOptions[correctIdx];
          correctIdx = 0;
        }
        adjustedOptions = adjustedOptions.slice(0, 4);
      }
    }
    correctIdx = Math.max(0, Math.min(correctIdx, adjustedOptions.length - 1));

    return {
      id: existing.id,
      question: synthesized.question,
      options: adjustedOptions,
      correctAnswer: correctIdx,
      explanation: synthesized.explanation,
      difficulty: existing.difficulty,
      bloomLevel: existing.bloomLevel,
      marks: existing.marks || 1,
    };
  }

  /**
   * Generates MCQ questions matching configuration (used in single-item regeneration).
   */
  generateMCQQuestions(config: GenerationConfig, count: number = 1): MCQQuestion[] {
    const questions: MCQQuestion[] = [];
    const pool = ACADEMIC_MCQ_BANK;
    for (let i = 0; i < count; i++) {
      const pick = pool[(i + Math.floor(Math.random() * pool.length)) % pool.length];
      const synthesized = this.synthesizeVariantQuestion(pick, config, i + 1);
      questions.push({
        id: `mcq_gen_${Date.now()}_${i + 1}_${Math.random().toString(36).substring(2, 6)}`,
        question: synthesized.question,
        options: [...synthesized.options],
        correctAnswer: synthesized.correctAnswer,
        explanation: synthesized.explanation,
        difficulty: config.difficulty === 'mixed' ? synthesized.difficulty : (config.difficulty as any) || synthesized.difficulty,
        bloomLevel: config.bloomLevel || synthesized.bloomLevel,
        marks: 1,
      });
    }
    return questions;
  }

  /**
   * Generates structured assessment with sections, mark weighting, and question distribution.
   */
  async generateAssessment(config: GenerationConfig): Promise<{
    meta: {
      title: string;
      duration: string;
      totalMarks: number;
      instructions: string;
    };
    questions: AssessmentQuestion[];
  }> {
    await this.delay(400);

    const aConfig = config.assessmentConfig;
    const title = aConfig?.title || `${config.courseCode}: Comprehensive Assessment on ${config.unitTitle || 'Core Modules'}`;
    const duration = `${aConfig?.durationMinutes || 60} Minutes`;
    const targetCount = aConfig?.questionCount || 8;
    const selectedTypes: AssessmentQuestionType[] =
      aConfig?.questionTypes && aConfig.questionTypes.length > 0
        ? aConfig.questionTypes
        : ['mcq', 'short_answer', 'long_answer', 'problem_solving'];

    const questions: AssessmentQuestion[] = [];
    const topicName = config.topicTitle || config.unitTitle || config.courseTitle;

    const templates: Record<AssessmentQuestionType, AssessmentQuestion[]> = {
      mcq: [
        {
          id: 'q_mcq_1',
          question: `In the context of ${topicName}, which property ensures transaction recovery without cascading aborts?`,
          type: 'mcq',
          options: ['Strict 2PL protocol', 'Basic timestamp ordering', 'Optimistic concurrency control', 'Thomas Write Rule'],
          correctAnswer: 0,
          rubric: 'Full mark for selecting option 1 (Strict 2PL).',
          marks: 2,
          difficulty: 'medium',
          bloomLevel: 'Understand',
          unitCoverage: config.unitTitle || 'Unit 1',
        },
      ],
      short_answer: [
        {
          id: 'q_short_1',
          question: `Define the primary difference between physical data independence and logical data independence in ${config.courseCode}. State one real-world scenario where logical data independence is tested.`,
          type: 'short_answer',
          rubric: '2 marks for clear distinction; 1 mark for valid scenario.',
          marks: 3,
          difficulty: 'easy',
          bloomLevel: 'Understand',
          unitCoverage: config.unitTitle || 'Unit 1',
        },
        {
          id: 'q_short_2',
          question: `State two practical reasons why high concurrency systems prefer row-level locking over table-level locking in relational engines.`,
          type: 'short_answer',
          rubric: '1.5 marks per correctly explained reason with respect to lock contention and throughput.',
          marks: 3,
          difficulty: 'medium',
          bloomLevel: 'Analyze',
          unitCoverage: config.unitTitle || 'Unit 2',
        },
      ],
      problem_solving: [
        {
          id: 'q_prob_1',
          question: `Given relation R(A, B, C, D, E) with Functional Dependencies F = { A -> BC, CD -> E, B -> D, E -> A }. Determine all candidate keys of relation R. Justify your derivation using attribute closure computation.`,
          type: 'problem_solving',
          rubric: '2 marks for computing (A)+, 2 marks for checking (CD)+ and (B)+, 2 marks for finding all minimal candidate keys.',
          marks: 6,
          difficulty: 'hard',
          bloomLevel: 'Apply',
          unitCoverage: config.unitTitle || 'Unit 3',
        },
      ],
      long_answer: [
        {
          id: 'q_long_1',
          question: `Critically evaluate the architecture of modern recovery management based on the ARIES algorithm (Analysis, Redo, and Undo). Explain how the Write-Ahead Logging (WAL) protocol maintains atomicity during an unexpected server crash.`,
          type: 'long_answer',
          rubric: '3 marks for ARIES phases; 3 marks for WAL protocol; 2 marks for transaction rollback explanation.',
          marks: 8,
          difficulty: 'hard',
          bloomLevel: 'Evaluate',
          unitCoverage: config.unitTitle || 'Unit 4',
        },
      ],
      case_study: [
        {
          id: 'q_case_1',
          question: `Case Study: An e-commerce platform during flash sale encounters high database deadlocks and slow checkout response times. Propose an end-to-end schema refinement and isolation level strategy to alleviate contention while preserving financial consistency.`,
          type: 'case_study',
          rubric: '3 marks for bottleneck diagnosis, 4 marks for isolation and locking design, 3 marks for schema/caching strategy.',
          marks: 10,
          difficulty: 'hard',
          bloomLevel: 'Create',
          unitCoverage: config.unitTitle || 'Capstone',
        },
      ],
      true_false: [
        {
          id: 'q_tf_1',
          question: `True or False: Every relation in Boyce-Codd Normal Form (BCNF) is guaranteed to preserve all original functional dependencies upon decomposition. Justify your answer in 2 lines.`,
          type: 'true_false',
          options: ['True', 'False'],
          correctAnswer: 'False',
          rubric: '1 mark for False; 1 mark for citing counter-example (e.g., Street, City, Zip).',
          marks: 2,
          difficulty: 'medium',
          bloomLevel: 'Analyze',
          unitCoverage: config.unitTitle || 'Unit 2',
        },
      ],
      fill_in_the_blank: [
        {
          id: 'q_fib_1',
          question: `In relational database query execution, the minimum cost evaluation plan is typically determined by the ________ component using system catalog statistics.`,
          type: 'fill_in_the_blank',
          correctAnswer: 'Query Optimizer',
          rubric: 'Full mark for Query Optimizer or Cost-Based Optimizer.',
          marks: 1,
          difficulty: 'easy',
          bloomLevel: 'Remember',
          unitCoverage: config.unitTitle || 'Unit 1',
        },
      ],
    };

    let idCounter = 1;
    while (questions.length < targetCount) {
      const type = selectedTypes[questions.length % selectedTypes.length];
      const available = templates[type] || templates.short_answer;
      const base = available[questions.length % available.length];

      questions.push({
        ...base,
        id: `asmt_q_${Date.now()}_${idCounter++}`,
      });
    }

    const calculatedTotal = questions.reduce((sum, q) => sum + (q.marks || 1), 0);

    return {
      meta: {
        title,
        duration,
        totalMarks: calculatedTotal,
        instructions:
          aConfig?.instructions ||
          '1. Answer all questions adhering to the specified mark allocation.\n2. Write assumptions clearly wherever applicable.\n3. Programmable calculators are prohibited.',
      },
      questions,
    };
  }

  /**
   * Generates a single replacement question for assessment regeneration.
   */
  async regenerateAssessmentQuestion(
    existing: AssessmentQuestion,
    config: GenerationConfig
  ): Promise<AssessmentQuestion> {
    await this.delay(250);

    const type = existing.type;
    const topic = config.topicTitle || config.unitTitle || 'the course curriculum';

    const replacements: Record<AssessmentQuestionType, AssessmentQuestion> = {
      mcq: {
        id: existing.id,
        question: `Under high concurrency in ${topic}, which mechanism dynamically detects deadlocks using directed cycles?`,
        type: 'mcq',
        options: ['Wait-For Graph (WFG)', 'Precedence Graph', 'Petri Net Model', 'Lamport Clock'],
        correctAnswer: 0,
        rubric: '2 marks for selecting Wait-For Graph.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      short_answer: {
        id: existing.id,
        question: `Explain why BCNF is strictly more restrictive than 3NF. Illustrate with a functional dependency condition involving a non-prime attribute.`,
        type: 'short_answer',
        rubric: '2 marks for strictness condition, 1 mark for dependency check explanation.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      problem_solving: {
        id: existing.id,
        question: `Calculate the maximum number of block pointers and key values that can fit inside an 8KB B+ tree index node with 16-byte keys and 8-byte child pointers. Show each calculation step clearly.`,
        type: 'problem_solving',
        rubric: 'Full marks for computing order p using the inequality (p * 8) + ((p-1) * 16) <= 8192.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      long_answer: {
        id: existing.id,
        question: `Analyze the performance trade-offs between Two-Phase Locking (2PL) and Snapshot Isolation in enterprise workloads. Describe anomalous behaviors such as Write Skew and how modern serializable snapshot isolation prevents them.`,
        type: 'long_answer',
        rubric: '3 marks for locking vs multiversion concurrency; 3 marks for Write Skew definition; 2 marks for SSI algorithm.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      case_study: {
        id: existing.id,
        question: `Architecture Audit: A regional hospital records 50,000 telemetry updates per second. Devise a dual-store relational and time-series persistence strategy to achieve 99.999% availability and instant query retrieval for emergency triage.`,
        type: 'case_study',
        rubric: '4 marks for architectural topology, 3 marks for ingestion pipeline, 3 marks for failover plan.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      true_false: {
        id: existing.id,
        question: `True or False: In relational algebra, the Natural Join operator is both associative and commutative. Justify your answer.`,
        type: 'true_false',
        options: ['True', 'False'],
        correctAnswer: 'True',
        rubric: '1 mark for True; 1 mark for showing mathematical proof of associativity and commutativity.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
      fill_in_the_blank: {
        id: existing.id,
        question: `The relational algebra operator that produces tuples that exist in relation R but do NOT exist in relation S is known as ________.`,
        type: 'fill_in_the_blank',
        correctAnswer: 'Set Difference (or Minus)',
        rubric: 'Full marks for Set Difference or Difference operator.',
        marks: existing.marks,
        difficulty: existing.difficulty,
        bloomLevel: existing.bloomLevel,
        unitCoverage: existing.unitCoverage,
      },
    };

    return replacements[type] || {
      ...existing,
      question: `Provide a detailed technical comparison of design strategies for ${topic} under resource constraints.`,
    };
  }

  /**
   * Generates a pedagogical classroom or laboratory activity.
   */
  async generateActivity(config: GenerationConfig): Promise<ActivityItem> {
    await this.delay(350);

    const aConfig = config.activityConfig;
    const actType = aConfig?.activityType || 'Problem Solving';
    const topic = config.topicTitle || config.unitTitle || config.courseTitle;

    return {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: aConfig?.title || `Collaborative Lab Investigation: Practical Schema Decomposition & ACID Validation in ${topic}`,
      activityType: actType,
      learningObjective:
        aConfig?.learningObjective ||
        `Enable students to diagnose real-world database design flaws, perform loss-free schema decompositions, and verify transactional isolation levels through hands-on SQL execution.`,
      duration: aConfig?.duration || '45 Minutes',
      participation: aConfig?.participation || 'Small Groups (3-4)',
      difficulty: (aConfig?.difficulty as any) || config.difficulty || 'medium',
      resources:
        aConfig?.resources ||
        'PostgreSQL or SQLite terminal interface, shared online collaboration document (Google Docs/Notion), and sample dataset files (employees_corrupted.csv).',
      facultyInstructions: [
        `Divide students into balanced teams of 3 to 4 with assigned roles: Schema Architect, Query Analyst, and Documenter.`,
        `Distribute the corrupted university registration schema with intentionally introduced 1NF and 2NF update anomalies.`,
        `Circulate among groups to verify closure computations for functional dependencies before students run DDL scripts.`,
        `Conduct a 10-minute debrief comparing team findings on isolation level concurrency behavior (Dirty Reads vs Non-repeatable reads).`,
      ],
      studentInstructions: [
        `Step 1 (10 mins): Inspect the unnormalized schema table. Identify at least 3 insertion, update, and deletion anomalies.`,
        `Step 2 (15 mins): Calculate the candidate keys using functional dependency closures. Decompose the relation into 3NF and check for lossless join.`,
        `Step 3 (10 mins): Launch two concurrent SQL terminal sessions. Simulate a concurrent booking update transaction and observe lock acquisition behavior.`,
        `Step 4 (10 mins): Consolidate your team findings into the evaluation template and prepare a 2-minute elevator summary for the class.`,
      ],
      deliverables: [
        'Normalized Relational Schema Diagram (Crow’s Foot notation)',
        'SQL script demonstrating clean lossless-join table creation and foreign keys',
        'One-page analytical summary justifying BCNF vs 3NF trade-offs made by the team',
      ],
      evaluationRubric: [
        {
          criterion: 'Anomaly Identification & Diagnosis',
          weight: '25%',
          description: 'Accurately discovers insertion, update, and deletion pitfalls in initial schema.',
        },
        {
          criterion: 'Decomposition Rigor & Normalization',
          weight: '35%',
          description: 'Calculates minimal candidate keys and produces lossless 3NF relations.',
        },
        {
          criterion: 'Practical SQL Verification',
          weight: '25%',
          description: 'Correctly implements relational integrity and demonstrates transaction isolation effects.',
        },
        {
          criterion: 'Teamwork & Presentation',
          weight: '15%',
          description: 'Clear collaborative division of responsibility and well-synthesized debrief presentation.',
        },
      ],
    };
  }

  /**
   * Generates comprehensive structured academic learning material / lecture notes.
   */
  async generateLearningMaterial(config: GenerationConfig): Promise<LearningMaterialItem> {
    await this.delay(450);

    const mConfig = config.materialConfig;
    const materialType = mConfig?.materialType || 'Lecture Notes';
    const topic = config.topicTitle || config.unitTitle || config.courseTitle;
    const targetCourse = `${config.courseCode}: ${config.courseTitle}`;

    const selectedSections = mConfig?.selectedSections || [
      'Introduction',
      'Learning Objectives',
      'Key Concepts',
      'Detailed Explanation',
      'Examples',
      'Applications',
      'Common Mistakes',
      'Summary',
      'Review Questions',
    ];

    const sectionDictionary: Record<string, { title: string; content: string }> = {
      Introduction: {
        title: `1. Introduction to ${topic}`,
        content: `In modern computer engineering, ${topic} forms the bedrock of scalable software infrastructure. This module equips students with the foundational theoretical principles, formal definitions, and operational mechanisms necessary to design reliable, high-performance systems for ${targetCourse}.`,
      },
      'Learning Objectives': {
        title: '2. Targeted Learning Outcomes (Bloom-Aligned)',
        content: `Upon successfully reviewing this academic module, students will be equipped to:
• Define and explain core axioms governing ${topic} (Cognitive Level: Understand)
• Apply algorithmic principles and mathematical proofs to solve boundary-case challenges (Cognitive Level: Apply)
• Analyze trade-offs between consistency, latency, and resource constraints in real-world deployments (Cognitive Level: Analyze)
• Formulate and justify structural design recommendations for enterprise applications (Cognitive Level: Evaluate)`,
      },
      'Key Concepts': {
        title: '3. Architectural Axioms & Key Concepts',
        content: `• Data Abstraction Hierarchy: Decoupling physical storage configurations from conceptual models.
• Transactional Invariants: Enforcing ACID guarantees (Atomicity, Consistency, Isolation, Durability) across distributed nodes.
• Deterministic State Transitions: Formulating system transitions through finite automata and formal relational logic.
• Concurrency Coordination: Balancing pessimistic locking constraints against lock-free optimistic concurrency schemes.`,
      },
      'Detailed Explanation': {
        title: `4. Comprehensive Technical Exposition: ${topic}`,
        content: `Modern computing environments demand high throughput while guaranteeing strict data veracity. When designing ${topic}, engineers must systematically balance performance against correctness.

4.1 Formal Mathematical Formulation
A system state S at time t can be modeled as a tuple S = (D, T, L), where D represents data entities, T denotes active concurrent processes, and L signifies active synchronization locks. The scheduling invariant guarantees that for any two conflicting operations O1 and O2 belonging to distinct processes, their execution sequence strictly mirrors an equivalent serial order.

4.2 Algorithmic Execution Pipeline
1. Ingestion & Validation: The parser analyzes syntax, verifies schema permissions, and creates an abstract syntax tree.
2. Optimization: The rule-based and cost-based planner applies algebraic transformations to minimize estimated I/O page faults.
3. Lock Acquisition: Before state mutations, appropriate row or table level locks are registered in the centralized lock table.
4. Write-Ahead Logging: Mutation vectors are committed to non-volatile WAL logs prior to dirty-page memory flushing, ensuring crash resilience.`,
      },
      Examples: {
        title: '5. Worked Mathematical & Practical Examples',
        content: `Example 5.1: Functional Dependency Closure & Key Determination
Given schema R(A, B, C, D) with F = { A -> B, B -> C, C -> D }.
• Compute Closure of A:
  Step 1: (A)+ = {A}
  Step 2: A -> B implies (A)+ = {A, B}
  Step 3: B -> C implies (A)+ = {A, B, C}
  Step 4: C -> D implies (A)+ = {A, B, C, D}
  Conclusion: A is a superkey and since no proper subset of {A} contains all attributes, {A} is the minimal Candidate Key.

Example 5.2: SQL Concurrency Anomaly Reproduction
Session A:
BEGIN TRANSACTION;
SELECT balance FROM Accounts WHERE id = 101; -- Reads 500
-- Session B updates balance to 600 and commits concurrently.
UPDATE Accounts SET balance = balance - 100 WHERE id = 101;
COMMIT;
Under READ COMMITTED isolation, Session A avoids dirty reads but will experience Non-Repeatable Reads.`,
      },
      Applications: {
        title: '6. Real-World Engineering Applications',
        content: `• High-Frequency Financial Settlement: Banking transaction ledgers utilize strict two-phase commit protocols and multi-version concurrency control (MVCC) to ensure zero double-spend anomalies.
• Distributed Cloud Microservices: Event-driven sagas and distributed locking mechanisms coordinate state between decentralized inventory and billing systems.
• Real-time Medical Telemetry: High-reliability relational schemas enforce referential integrity to prevent critical patient record mismatches.`,
      },
      'Common Mistakes': {
        title: '7. Common Student Pitfalls & Misconceptions',
        content: `❌ Mistake 1: Confusing 3NF with BCNF by assuming candidate keys and superkeys are identical.
✓ Clarification: BCNF strictly requires every determinant X in X -> Y to be a Superkey. 3NF allows Y to be a prime attribute even if X is not a superkey.

❌ Mistake 2: Believing that adding indexes unconditionally speeds up database transactions.
✓ Clarification: While indexes dramatically accelerate SELECT query lookups, each INSERT, UPDATE, and DELETE operation incurs additional I/O overhead to maintain B-Tree balance.

❌ Mistake 3: Assuming that 'Durability' prevents data loss during an ongoing uncommitted power outage.
✓ Clarification: Durability guarantees that committed transactions survive subsequent crashes; uncommitted changes are strictly rolled back by WAL recovery.`,
      },
      Summary: {
        title: '8. Executive Summary & Takeaways',
        content: `• ${topic} establishes the rigorous foundation for transactional integrity, predictable concurrency, and mathematical data modeling.
• Always apply systematic normal form criteria to mitigate data anomalies before physical schema implementation.
• Concurrency control protocols must be selected deliberately based on read-to-write ratios and latency tolerance.`,
      },
      'Review Questions': {
        title: '9. Self-Assessment & Review Questions',
        content: `1. Explain why 3NF is always dependency-preserving, whereas BCNF decomposition may sometimes forfeit dependency preservation.
2. Outline the three operational phases of the ARIES recovery algorithm and describe the function of the Log Sequence Number (LSN).
3. Under what conditions will two concurrent transactions trigger a Phantom Read anomaly under Repeatable Read isolation?
4. Differentiate between dense and sparse index structures with respect to disk block pointers.`,
      },
    };

    const sections: MaterialSection[] = selectedSections.map((secName, idx) => {
      const found = sectionDictionary[secName] || {
        title: `${idx + 1}. ${secName}`,
        content: `Detailed academic guidance and structural insights regarding ${secName} in the context of ${topic}.`,
      };
      return {
        id: `sec_${Date.now()}_${idx + 1}`,
        sectionName: secName,
        title: found.title,
        content: found.content,
      };
    });

    return {
      id: `mat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: mConfig?.title || `Comprehensive Faculty Notes: Foundations of ${topic}`,
      materialType,
      depth: (mConfig?.depth as any) || 'Standard Academic',
      targetLevel: (mConfig?.targetLevel as any) || 'Undergraduate (Year 3-4)',
      teachingStyle: (mConfig?.teachingStyle as any) || 'Deep Exposition',
      sections,
    };
  }

  private synthesizeVariantQuestion(
    base: QuestionTemplate,
    config: GenerationConfig,
    index: number
  ): QuestionTemplate {
    const topic = config.topicTitle || config.unitTitle || config.courseTitle;
    return {
      topicKeywords: base.topicKeywords,
      courseKeywords: base.courseKeywords,
      question: `[Scenario ${index}] In an academic laboratory analyzing ${topic}, ${base.question.toLowerCase().startsWith('in ') ? base.question.substring(3) : base.question}`,
      options: [...base.options],
      correctAnswer: base.correctAnswer,
      explanation: `${base.explanation} (Applied specifically to ${topic}).`,
      bloomLevel: base.bloomLevel,
      difficulty: base.difficulty,
    };
  }
}

export const contentGenerationService = new ContentGenerationService();
