import { Course } from '../types/course';
import { INITIAL_DEMO_FACULTY } from './mockFaculty';

export const INITIAL_MOCK_COURSES: Course[] = [
  {
    id: 'course_cs301_dbms',
    facultyId: INITIAL_DEMO_FACULTY.id,
    courseCode: 'CS301',
    title: 'Database Management Systems',
    department: 'Computer Science & Engineering',
    program: 'B.Tech Computer Science',
    semester: 5,
    academicYear: '2025-2026',
    credits: 4,
    description:
      'Foundations of relational database design, data models, relational algebra, SQL optimization, schema normalization, transaction management, and crash recovery.',
    syllabus: `Course Objective:
To introduce the fundamental concepts of database systems, data models, SQL queries, relational database design principles, and transactional integrity.

Module 1: Introduction & Architecture
Database approach vs File systems, Data independence, 3-tier DBMS Architecture, Data abstraction, and Data Models.

Module 2: Relational Model & Relational Algebra
Relational model concepts, Relational integrity constraints, Keys, Relational algebra operators: Selection, Projection, Cartesian Product, Join, and Set operations.

Module 3: Structured Query Language (SQL)
DDL, DML, DCL, Complex nested queries, Aggregations, Group By, Having, Joins, Triggers, Views, and Embedded SQL.

Module 4: Schema Refinement & Normalization
Functional dependencies, Decomposition anomalies, Normal forms: 1NF, 2NF, 3NF, BCNF, Multi-valued dependencies, and 4NF.

Module 5: Transactions, Concurrency & Recovery
ACID properties, Serializability, Concurrency control protocols: Two-phase locking (2PL), Timestamp ordering, Deadlock detection, and Write-Ahead Logging (WAL).`,
    units: [
      {
        id: 'unit_cs301_1',
        courseId: 'course_cs301_dbms',
        unitNumber: 1,
        title: 'Introduction to Databases & Architecture',
        description: 'Evolution of database technology, system components, and conceptual data modeling.',
        topics: [
          {
            id: 'top_cs301_1_1',
            unitId: 'unit_cs301_1',
            title: 'Database Concepts & File System Limitations',
            description: 'Data redundancy, inconsistency, access difficulties, and security isolation in early systems.',
            estimatedHours: 3,
            learningObjectives: ['Identify limitations of flat-file architectures', 'Explain database abstraction levels'],
          },
          {
            id: 'top_cs301_1_2',
            unitId: 'unit_cs301_1',
            title: 'Three-Schema DBMS Architecture',
            description: 'Internal, conceptual, and external schemas; physical and logical data independence.',
            estimatedHours: 3,
            learningObjectives: ['Diagram the ANSI/SPARC 3-tier DBMS architecture'],
          },
          {
            id: 'top_cs301_1_3',
            unitId: 'unit_cs301_1',
            title: 'Entity-Relationship (ER) Modeling',
            description: 'Entities, attributes, relationships, cardinalities, weak entity types, and enhanced ER diagrams.',
            estimatedHours: 4,
            learningObjectives: ['Construct ER schemas for enterprise domain specifications'],
          },
        ],
      },
      {
        id: 'unit_cs301_2',
        courseId: 'course_cs301_dbms',
        unitNumber: 2,
        title: 'The Relational Model & Relational Algebra',
        description: 'Formal relational foundations, integrity constraints, and query calculus.',
        topics: [
          {
            id: 'top_cs301_2_1',
            unitId: 'unit_cs301_2',
            title: 'Relations, Domains & Relational Integrity Constraints',
            description: 'Domain constraints, entity integrity, referential integrity, and foreign keys.',
            estimatedHours: 3,
            learningObjectives: ['Define constraints and explain cascading deletions'],
          },
          {
            id: 'top_cs301_2_2',
            unitId: 'unit_cs301_2',
            title: 'Relational Algebra Operators',
            description: 'Unary and binary relational operators, natural join, equijoin, division, and theta-joins.',
            estimatedHours: 5,
            learningObjectives: ['Formulate algebraic expressions for relational queries'],
          },
        ],
      },
      {
        id: 'unit_cs301_3',
        courseId: 'course_cs301_dbms',
        unitNumber: 3,
        title: 'SQL: Queries, Constraints & Programmability',
        description: 'Practical SQL data definition, data manipulation, view creation, and stored procedures.',
        topics: [
          {
            id: 'top_cs301_3_1',
            unitId: 'unit_cs301_3',
            title: 'DDL & Complex DML Queries',
            description: 'SELECT query syntax, multi-table joins, subqueries, correlated subqueries, and EXISTS clauses.',
            estimatedHours: 5,
            learningObjectives: ['Write optimized SQL statements for multi-relation joins'],
          },
          {
            id: 'top_cs301_3_2',
            unitId: 'unit_cs301_3',
            title: 'Aggregate Functions & Grouping',
            description: 'COUNT, SUM, AVG, MIN, MAX with GROUP BY and HAVING filters.',
            estimatedHours: 3,
            learningObjectives: ['Compute grouped analytical metrics from large datasets'],
          },
          {
            id: 'top_cs301_3_3',
            unitId: 'unit_cs301_3',
            title: 'Views, Assertions & Database Triggers',
            description: 'Updatable vs read-only views, ECA (Event-Condition-Action) trigger rules.',
            estimatedHours: 4,
            learningObjectives: ['Implement active database rules using declarative triggers'],
          },
        ],
      },
      {
        id: 'unit_cs301_4',
        courseId: 'course_cs301_dbms',
        unitNumber: 4,
        title: 'Normalization & Schema Refinement',
        description: 'Functional dependencies, normal forms, and lossless decomposition algorithms.',
        topics: [
          {
            id: 'top_cs301_4_1',
            unitId: 'unit_cs301_4',
            title: 'Functional Dependencies & Armstrong Axioms',
            description: 'Closure of attributes, canonical cover, and dependency preservation test.',
            estimatedHours: 4,
            learningObjectives: ['Compute attribute closures and minimal covers'],
          },
          {
            id: 'top_cs301_4_2',
            unitId: 'unit_cs301_4',
            title: 'Normal Forms (1NF, 2NF, 3NF & BCNF)',
            description: 'Anomalies of insertion, deletion, and modification; Boyce-Codd normal form decomposition.',
            estimatedHours: 5,
            learningObjectives: ['Decompose unnormalized relational tables into BCNF'],
          },
        ],
      },
      {
        id: 'unit_cs301_5',
        courseId: 'course_cs301_dbms',
        unitNumber: 5,
        title: 'Transactions, Concurrency & Recovery',
        description: 'ACID guarantees, conflict serializability, locking protocols, and WAL recovery.',
        topics: [
          {
            id: 'top_cs301_5_1',
            unitId: 'unit_cs301_5',
            title: 'ACID Properties & Transaction States',
            description: 'Atomicity, Consistency, Isolation, Durability, and transaction life cycles.',
            estimatedHours: 3,
            learningObjectives: ['Analyze schedule execution anomalies and dirty reads'],
          },
          {
            id: 'top_cs301_5_2',
            unitId: 'unit_cs301_5',
            title: 'Concurrency Control & Two-Phase Locking',
            description: 'Conflict and view serializability, precedence graphs, strict 2PL, and deadlock handling.',
            estimatedHours: 4,
            learningObjectives: ['Test schedules for conflict serializability'],
          },
          {
            id: 'top_cs301_5_3',
            unitId: 'unit_cs301_5',
            title: 'Crash Recovery & Write-Ahead Logging',
            description: 'Steal/No-Force buffer management, checkpoints, and ARIES recovery algorithm.',
            estimatedHours: 4,
            learningObjectives: ['Explain undo/redo recovery mechanisms'],
          },
        ],
      },
    ],
    courseOutcomes: [
      {
        id: 'co_cs301_1',
        courseId: 'course_cs301_dbms',
        code: 'CO1',
        description: 'Understand fundamental relational architecture, data models, and database engine structures.',
        bloomLevel: 'Understand',
      },
      {
        id: 'co_cs301_2',
        courseId: 'course_cs301_dbms',
        code: 'CO2',
        description: 'Design conceptual schema models and ER diagrams for complex enterprise application domains.',
        bloomLevel: 'Create',
      },
      {
        id: 'co_cs301_3',
        courseId: 'course_cs301_dbms',
        code: 'CO3',
        description: 'Apply relational algebra and SQL queries to manipulate and retrieve data from normalized tables.',
        bloomLevel: 'Apply',
      },
      {
        id: 'co_cs301_4',
        courseId: 'course_cs301_dbms',
        code: 'CO4',
        description: 'Analyze relational schemas to eliminate redundancy and update anomalies using normalization up to BCNF.',
        bloomLevel: 'Analyze',
      },
      {
        id: 'co_cs301_5',
        courseId: 'course_cs301_dbms',
        code: 'CO5',
        description: 'Evaluate concurrency control protocols and crash recovery mechanisms to guarantee transactional integrity.',
        bloomLevel: 'Evaluate',
      },
    ],
    references: [
      {
        id: 'ref_cs301_1',
        title: 'Database System Concepts (7th Edition)',
        author: 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan',
        type: 'book',
        publisher: 'McGraw-Hill Education',
        year: 2019,
        edition: '7th',
      },
      {
        id: 'ref_cs301_2',
        title: 'Fundamentals of Database Systems (7th Edition)',
        author: 'Ramez Elmasri, Shamkant B. Navathe',
        type: 'book',
        publisher: 'Pearson Education',
        year: 2016,
        edition: '7th',
      },
      {
        id: 'ref_cs301_3',
        title: 'PostgreSQL Official Documentation & SQL Syntax Standard',
        author: 'PostgreSQL Global Development Group',
        type: 'website',
        url: 'https://www.postgresql.org/docs/',
        description: 'Authoritative documentation on SQL DDL, indexes, execution plans, and query optimizations.',
      },
    ],
    customResources: [
      {
        id: 'cust_cs301_1',
        title: 'DBMS Lab Manual: MySQL & PostgreSQL Benchmarking Exercises',
        author: 'Dr. Ananya Sharma',
        type: 'document',
        description: 'Faculty-authored lab workbook containing 14 weekly experiments, sample schemas, and indexing exercises.',
        isCustom: true,
      },
      {
        id: 'cust_cs301_2',
        title: 'Lecture Slides on BCNF Decomposition Step-by-Step Proofs',
        author: 'Dr. Ananya Sharma',
        type: 'notes',
        url: 'https://drive.google.com/sample-notes/bcnf-proofs',
        description: 'Interactive slide deck walking through 12 difficult decomposition examination problems.',
        isCustom: true,
      },
    ],
    status: 'active',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-03-22T14:15:00.000Z',
  },
  {
    id: 'course_cs302_os',
    facultyId: INITIAL_DEMO_FACULTY.id,
    courseCode: 'CS302',
    title: 'Operating Systems & System Programming',
    department: 'Computer Science & Engineering',
    program: 'B.Tech Computer Science',
    semester: 5,
    academicYear: '2025-2026',
    credits: 4,
    description:
      'Principles of modern computer operating systems: kernel structures, multiprogramming, thread synchronization, CPU scheduling, virtual memory, and distributed file systems.',
    syllabus: `Module 1: Kernel Architecture & Process Management
OS services, System calls, Process state transition model, Process Control Block (PCB), Context switching, and Inter-process Communication (IPC).

Module 2: Multithreading & CPU Scheduling
User vs Kernel threads, POSIX Pthreads, Scheduling criteria, Algorithms: FCFS, SJF, Priority, Round Robin, Multilevel Feedback Queues.

Module 3: Process Synchronization & Deadlocks
Critical section problem, Peterson's algorithm, Hardware atomic primitives, Semaphores, Monitors, Classical problems (Dining Philosophers, Readers-Writers), Deadlock characterization, Prevention, Banker's avoidance algorithm.

Module 4: Memory Management & Paging
Address binding, Swapping, Contiguous allocation, Paging, Page table structure, Inverted page tables, Segmentation.

Module 5: Virtual Memory, File Systems & I/O
Demand paging, Page replacement algorithms (FIFO, LRU, Optimal), Thrashing, File system interface, Allocation methods (Contiguous, Linked, Indexed), Disk scheduling.`,
    units: [
      {
        id: 'unit_cs302_1',
        courseId: 'course_cs302_os',
        unitNumber: 1,
        title: 'OS Structure & Process Control',
        description: 'Kernel abstractions, user/kernel dual mode, system call interface, and process life cycle.',
        topics: [
          {
            id: 'top_cs302_1_1',
            unitId: 'unit_cs302_1',
            title: 'Dual-Mode Operation & System Calls',
            description: 'Hardware protection, privilege levels, system call dispatch vector, and trap handlers.',
            estimatedHours: 3,
          },
          {
            id: 'top_cs302_1_2',
            unitId: 'unit_cs302_1',
            title: 'Process State Model & Context Switching',
            description: 'PCB structure, scheduler queues, context switch overhead, and process creation via fork().',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs302_2',
        courseId: 'course_cs302_os',
        unitNumber: 2,
        title: 'CPU Scheduling & Threading Models',
        description: 'Kernel vs user threads and CPU dispatch policies.',
        topics: [
          {
            id: 'top_cs302_2_1',
            unitId: 'unit_cs302_2',
            title: 'Preemptive vs Non-Preemptive Scheduling',
            description: 'Round Robin time quantum selection, priority inversion, and aging techniques.',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs302_3',
        courseId: 'course_cs302_os',
        unitNumber: 3,
        title: 'Synchronization & Deadlock Avoidance',
        description: 'Race conditions, critical sections, semaphores, mutexes, and Banker algorithm.',
        topics: [
          {
            id: 'top_cs302_3_1',
            unitId: 'unit_cs302_3',
            title: 'Semaphores & Classical Concurrency Problems',
            description: 'Counting vs binary semaphores; Producer-Consumer, Readers-Writers synchronization.',
            estimatedHours: 5,
          },
          {
            id: 'top_cs302_3_2',
            unitId: 'unit_cs302_3',
            title: 'Deadlock Detection & Avoidance Algorithms',
            description: 'Resource allocation graphs, Coffman conditions, and safety algorithm checks.',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs302_4',
        courseId: 'course_cs302_os',
        unitNumber: 4,
        title: 'Memory Management & Virtual Memory',
        description: 'Hierarchical page tables, TLBs, demand paging, and page fault resolution.',
        topics: [
          {
            id: 'top_cs302_4_1',
            unitId: 'unit_cs302_4',
            title: 'Paging Architecture & Translation Lookaside Buffers',
            description: 'Virtual-to-physical address translation, multi-level paging, and effective memory access time.',
            estimatedHours: 5,
          },
          {
            id: 'top_cs302_4_2',
            unitId: 'unit_cs302_4',
            title: 'Page Replacement Algorithms & Thrashing',
            description: 'Belady anomaly in FIFO, LRU approximation using reference bits, and working set model.',
            estimatedHours: 4,
          },
        ],
      },
    ],
    courseOutcomes: [
      {
        id: 'co_cs302_1',
        courseId: 'course_cs302_os',
        code: 'CO1',
        description: 'Understand operating system architectures, dual-mode execution, and hardware interrupt systems.',
        bloomLevel: 'Understand',
      },
      {
        id: 'co_cs302_2',
        courseId: 'course_cs302_os',
        code: 'CO2',
        description: 'Analyze process scheduling and threading models for multi-core hardware platforms.',
        bloomLevel: 'Analyze',
      },
      {
        id: 'co_cs302_3',
        courseId: 'course_cs302_os',
        code: 'CO3',
        description: 'Design deadlock-free thread synchronization solutions using semaphores and mutex locks.',
        bloomLevel: 'Apply',
      },
      {
        id: 'co_cs302_4',
        courseId: 'course_cs302_os',
        code: 'CO4',
        description: 'Evaluate virtual memory page replacement policies and address translation mechanisms.',
        bloomLevel: 'Evaluate',
      },
    ],
    references: [
      {
        id: 'ref_cs302_1',
        title: 'Operating System Concepts (10th Edition)',
        author: 'Silberschatz, Galvin, Gagne',
        type: 'book',
        publisher: 'Wiley',
        year: 2018,
        edition: '10th',
      },
      {
        id: 'ref_cs302_2',
        title: 'Modern Operating Systems (4th Edition)',
        author: 'Andrew S. Tanenbaum, Herbert Bos',
        type: 'book',
        publisher: 'Pearson',
        year: 2015,
        edition: '4th',
      },
    ],
    customResources: [
      {
        id: 'cust_cs302_1',
        title: 'Linux Kernel System Call Tracing with strace & GDB',
        author: 'Dr. Ananya Sharma',
        type: 'notes',
        description: 'Practical debugging guide for undergraduate operating systems laboratory.',
        isCustom: true,
      },
    ],
    status: 'active',
    createdAt: '2026-01-12T09:00:00.000Z',
    updatedAt: '2026-03-20T11:00:00.000Z',
  },
  {
    id: 'course_cs303_cn',
    facultyId: INITIAL_DEMO_FACULTY.id,
    courseCode: 'CS303',
    title: 'Computer Networks & Internet Protocols',
    department: 'Computer Science & Engineering',
    program: 'B.Tech Computer Science',
    semester: 6,
    academicYear: '2025-2026',
    credits: 4,
    description:
      'Theoretical and practical study of layered computer networking protocols: physical transmission, link framing, IPv4/IPv6 routing, TCP congestion control, and modern application protocols.',
    syllabus: `Unit 1: Fundamentals of Data Communication & Layered Models
OSI 7-Layer model vs TCP/IP Suite, Physical media, Bandwidth-delay product, Packet switching vs Circuit switching.

Unit 2: Data Link Layer & Medium Access
Framing, Error detection (CRC), Sliding window protocols, CSMA/CD, Ethernet IEEE 802.3 standards, Switched LANs.

Unit 3: Network Layer & Routing Protocols
IPv4 addressing, Subnetting, CIDR, NAT, IPv6 transition, Distance-Vector (RIP) vs Link-State (OSPF) routing, BGP inter-domain routing.

Unit 4: Transport Layer Protocols
Port multiplexing, UDP, Reliable byte stream delivery, TCP 3-way handshake, Flow control (Sliding window), Congestion control (Slow start, Congestion avoidance, Fast retransmit).

Unit 5: Application Protocols & Network Security
DNS hierarchical resolution, HTTP/1.1, HTTP/2, TLS encryption handshake, Firewalls, and Symmetric vs Asymmetric cryptography.`,
    units: [
      {
        id: 'unit_cs303_1',
        courseId: 'course_cs303_cn',
        unitNumber: 1,
        title: 'Layered Architectures & Data Transmission',
        description: 'Network edge, core, packet delays, and protocol stacks.',
        topics: [
          {
            id: 'top_cs303_1_1',
            unitId: 'unit_cs303_1',
            title: 'Protocol Layering & Packet Delay Components',
            description: 'Transmission, propagation, queuing, and processing delays.',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs303_2',
        courseId: 'course_cs303_cn',
        unitNumber: 2,
        title: 'Network Layer: Addressing & Routing',
        description: 'CIDR, subnet planning, Dijkstra shortest path routing, and BGP.',
        topics: [
          {
            id: 'top_cs303_2_1',
            unitId: 'unit_cs303_2',
            title: 'IPv4 Subnetting & CIDR Address Planning',
            description: 'Classless addressing, subnet masks, and longest prefix matching.',
            estimatedHours: 5,
          },
          {
            id: 'top_cs303_2_2',
            unitId: 'unit_cs303_2',
            title: 'OSPF Link-State & BGP Path Vector Routing',
            description: 'Link state advertisements, Dijkstra algorithm, and autonomous systems.',
            estimatedHours: 5,
          },
        ],
      },
      {
        id: 'unit_cs303_3',
        courseId: 'course_cs303_cn',
        unitNumber: 3,
        title: 'Transport Layer & Congestion Control',
        description: 'TCP state machine, sliding window flow control, and AIMD congestion control.',
        topics: [
          {
            id: 'top_cs303_3_1',
            unitId: 'unit_cs303_3',
            title: 'TCP Connection Management & Reliable Transfer',
            description: 'SYN/ACK handshakes, sequence numbers, checksums, and timers.',
            estimatedHours: 4,
          },
          {
            id: 'top_cs303_3_2',
            unitId: 'unit_cs303_3',
            title: 'TCP Congestion Control Algorithms',
            description: 'Additive Increase Multiplicative Decrease (AIMD), Tahoe, and Reno.',
            estimatedHours: 4,
          },
        ],
      },
    ],
    courseOutcomes: [
      {
        id: 'co_cs303_1',
        courseId: 'course_cs303_cn',
        code: 'CO1',
        description: 'Explain foundational principles of network layering and packet switching.',
        bloomLevel: 'Understand',
      },
      {
        id: 'co_cs303_2',
        courseId: 'course_cs303_cn',
        code: 'CO2',
        description: 'Design IPv4/IPv6 hierarchical addressing and CIDR subnet topologies for enterprise networks.',
        bloomLevel: 'Create',
      },
      {
        id: 'co_cs303_3',
        courseId: 'course_cs303_cn',
        code: 'CO3',
        description: 'Analyze transport protocol dynamics, throughput constraints, and congestion avoidance schemes.',
        bloomLevel: 'Analyze',
      },
    ],
    references: [
      {
        id: 'ref_cs303_1',
        title: 'Computer Networking: A Top-Down Approach (8th Edition)',
        author: 'James F. Kurose, Keith W. Ross',
        type: 'book',
        publisher: 'Pearson',
        year: 2021,
        edition: '8th',
      },
    ],
    customResources: [
      {
        id: 'cust_cs303_1',
        title: 'Wireshark Network Packet Inspection Cheat Sheet',
        author: 'Dr. Ananya Sharma',
        type: 'document',
        description: 'Step-by-step filters for analyzing TCP handshakes and HTTP payloads.',
        isCustom: true,
      },
    ],
    status: 'active',
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-03-21T09:30:00.000Z',
  },
  {
    id: 'course_cs304_se',
    facultyId: INITIAL_DEMO_FACULTY.id,
    courseCode: 'CS304',
    title: 'Software Engineering & Agile Methodologies',
    department: 'Computer Science & Engineering',
    program: 'B.Tech Computer Science',
    semester: 6,
    academicYear: '2025-2026',
    credits: 3,
    description:
      'Methodologies for engineering large-scale software systems: Agile Scrum lifecycles, requirements engineering, UML modeling, architectural patterns, automated test strategies, and DevOps CI/CD pipelines.',
    syllabus: `Unit 1: Software Process Models & Agile Philosophy
Waterfall, V-Model, Spiral, Agile Manifesto principles, Scrum framework: Sprints, Epics, User stories, Retrospectives.

Unit 2: Requirements Analysis & Specification
Functional vs Non-functional requirements, Use Case modeling, SRS documentation (IEEE 830), Acceptance criteria.

Unit 3: Architectural Design & Design Patterns
Layered, Microservices, Event-driven architectures; Gang of Four design patterns (Creational, Structural, Behavioral).

Unit 4: Quality Assurance & Testing
Unit testing, Integration testing, Mock objects, Test-Driven Development (TDD), Code coverage, Static analysis.

Unit 5: DevOps, Maintenance & Continuous Delivery
Git branching models, CI/CD pipelines, Docker containerization, Configuration management, and Technical debt.`,
    units: [
      {
        id: 'unit_cs304_1',
        courseId: 'course_cs304_se',
        unitNumber: 1,
        title: 'Process Frameworks & Agile Development',
        description: 'Comparative process life cycles, Scrum ceremonies, and velocity tracking.',
        topics: [
          {
            id: 'top_cs304_1_1',
            unitId: 'unit_cs304_1',
            title: 'Scrum Lifecycle & Backlog Grooming',
            description: 'Sprint planning, user story estimation using story points, and burndown charts.',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs304_2',
        courseId: 'course_cs304_se',
        unitNumber: 2,
        title: 'Architectural Patterns & Clean Design',
        description: 'Software architecture, modularity, coupling, cohesion, and refactoring.',
        topics: [
          {
            id: 'top_cs304_2_1',
            unitId: 'unit_cs304_2',
            title: 'SOLID Design Principles & Design Patterns',
            description: 'Single Responsibility, Open/Closed, Liskov, Interface segregation, and Dependency injection.',
            estimatedHours: 5,
          },
        ],
      },
      {
        id: 'unit_cs304_3',
        courseId: 'course_cs304_se',
        unitNumber: 3,
        title: 'Automated Testing & Continuous Delivery',
        description: 'TDD cycles, integration harnesses, and CI/CD pipelines.',
        topics: [
          {
            id: 'top_cs304_3_1',
            unitId: 'unit_cs304_3',
            title: 'Test-Driven Development (TDD) & Mocking',
            description: 'Red-Green-Refactor loop, boundary value analysis, and mocking dependencies.',
            estimatedHours: 4,
          },
        ],
      },
    ],
    courseOutcomes: [
      {
        id: 'co_cs304_1',
        courseId: 'course_cs304_se',
        code: 'CO1',
        description: 'Select appropriate software development life cycle models and agile practices for project constraints.',
        bloomLevel: 'Apply',
      },
      {
        id: 'co_cs304_2',
        courseId: 'course_cs304_se',
        code: 'CO2',
        description: 'Architect scalable software designs utilizing SOLID principles and proven design patterns.',
        bloomLevel: 'Create',
      },
      {
        id: 'co_cs304_3',
        courseId: 'course_cs304_se',
        code: 'CO3',
        description: 'Formulate comprehensive automated testing strategies and verify system code quality.',
        bloomLevel: 'Evaluate',
      },
    ],
    references: [
      {
        id: 'ref_cs304_1',
        title: 'Software Engineering: A Practitioner’s Approach (9th Edition)',
        author: 'Roger S. Pressman, Bruce R. Maxim',
        type: 'book',
        publisher: 'McGraw-Hill',
        year: 2020,
        edition: '9th',
      },
    ],
    customResources: [
      {
        id: 'cust_cs304_1',
        title: 'Rubric Template: Capstone Project Evaluation Form',
        author: 'Dr. Ananya Sharma',
        type: 'document',
        description: 'ABET-compliant grading matrix for team sprint demos and pull request code reviews.',
        isCustom: true,
      },
    ],
    status: 'active',
    createdAt: '2026-01-20T11:00:00.000Z',
    updatedAt: '2026-03-19T16:20:00.000Z',
  },
  {
    id: 'course_cs305_ai',
    facultyId: INITIAL_DEMO_FACULTY.id,
    courseCode: 'CS305',
    title: 'Foundations of Artificial Intelligence',
    department: 'Computer Science & Engineering',
    program: 'B.Tech Computer Science & AI',
    semester: 7,
    academicYear: '2025-2026',
    credits: 4,
    description:
      'Rigorous introduction to intelligent agent design: informed search heuristics, adversarial game trees, propositional and first-order logic, probabilistic reasoning, and introduction to supervised learning.',
    syllabus: `Unit 1: Intelligent Agents & Problem Formulation
Agent architectures, PEAS task environment specifications, State spaces, Uninformed search: BFS, DFS, Uniform Cost Search.

Unit 2: Informed Search & Heuristics
Greedy Best-First Search, A* search algorithm, Admissibility and consistency of heuristics, Iterative Deepening A*, Memory-bounded search.

Unit 3: Adversarial Search & Games
Game theory basics, Minimax algorithm, Alpha-Beta pruning, Heuristic evaluation functions, Monte Carlo Tree Search (MCTS).

Unit 4: Knowledge Representation & Logic
Propositional logic, Inference via resolution, First-Order Logic (FOL), Unification, Forward and backward chaining, Ontologies.

Unit 5: Uncertainty, Probabilistic Reasoning & Machine Learning
Axioms of probability, Bayes Rule, Bayesian Networks, Conditional independence, Introduction to Decision Trees and Neural Networks.`,
    units: [
      {
        id: 'unit_cs305_1',
        courseId: 'course_cs305_ai',
        unitNumber: 1,
        title: 'Problem Spaces & Heuristic Search',
        description: 'State space representations, agent taxonomy, A* optimality proofs.',
        topics: [
          {
            id: 'top_cs305_1_1',
            unitId: 'unit_cs305_1',
            title: 'Agent Architectures & Problem Formulation',
            description: 'Reflex vs goal-based agents, state graphs, and search trees.',
            estimatedHours: 4,
          },
          {
            id: 'top_cs305_1_2',
            unitId: 'unit_cs305_1',
            title: 'A* Algorithm & Admissible Heuristics',
            description: 'f(n) = g(n) + h(n), optimality proof with consistent heuristics, and relaxation.',
            estimatedHours: 5,
          },
        ],
      },
      {
        id: 'unit_cs305_2',
        courseId: 'course_cs305_ai',
        unitNumber: 2,
        title: 'Adversarial Games & Constraint Satisfaction',
        description: 'Minimax search, Alpha-Beta pruning, and CSP backtracking solvers.',
        topics: [
          {
            id: 'top_cs305_2_1',
            unitId: 'unit_cs305_2',
            title: 'Minimax & Alpha-Beta Pruning Algorithms',
            description: 'Zero-sum two-player games, optimal play, and pruning branch cutoffs.',
            estimatedHours: 4,
          },
        ],
      },
      {
        id: 'unit_cs305_3',
        courseId: 'course_cs305_ai',
        unitNumber: 3,
        title: 'Probabilistic Reasoning & Bayesian Networks',
        description: 'Bayesian conditioning, joint distributions, and conditional independence.',
        topics: [
          {
            id: 'top_cs305_3_1',
            unitId: 'unit_cs305_3',
            title: 'Bayes Rule & Bayesian Belief Networks',
            description: 'Directed Acyclic Graphs of conditional probabilities, d-separation, and inference.',
            estimatedHours: 5,
          },
        ],
      },
    ],
    courseOutcomes: [
      {
        id: 'co_cs305_1',
        courseId: 'course_cs305_ai',
        code: 'CO1',
        description: 'Formulate real-world problems as state-space search tasks and design admissible heuristics.',
        bloomLevel: 'Apply',
      },
      {
        id: 'co_cs305_2',
        courseId: 'course_cs305_ai',
        code: 'CO2',
        description: 'Apply minimax and alpha-beta game search strategies to optimize multi-agent decisions.',
        bloomLevel: 'Analyze',
      },
      {
        id: 'co_cs305_3',
        courseId: 'course_cs305_ai',
        code: 'CO3',
        description: 'Construct Bayesian networks to perform probabilistic inference under uncertainty.',
        bloomLevel: 'Create',
      },
    ],
    references: [
      {
        id: 'ref_cs305_1',
        title: 'Artificial Intelligence: A Modern Approach (4th Edition)',
        author: 'Stuart Russell, Peter Norvig',
        type: 'book',
        publisher: 'Pearson',
        year: 2020,
        edition: '4th',
      },
    ],
    customResources: [
      {
        id: 'cust_cs305_1',
        title: 'Python Notebook: A* Search vs Dijkstra Visualizer',
        author: 'Dr. Ananya Sharma',
        type: 'document',
        description: 'Interactive Jupyter simulation for graph pathfinding benchmarks.',
        isCustom: true,
      },
    ],
    status: 'active',
    createdAt: '2026-01-25T14:00:00.000Z',
    updatedAt: '2026-03-18T10:00:00.000Z',
  },
];
