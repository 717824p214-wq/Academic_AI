import { Institution } from '../types/institution';

export const MOCK_INSTITUTIONS: Institution[] = [
  {
    id: 'inst-1',
    name: 'Demo Institute of Technology (DIT)',
    code: 'DIT-TECH',
    emailDomains: ['edugen.demo', 'dit.edu', 'dit.ac.in'],
    status: 'active',
  },
  {
    id: 'inst-2',
    name: 'Demo University Department of Academic Sciences',
    code: 'DEMO-UNIV',
    emailDomains: ['demouniv.edu', 'university.ac.in'],
    status: 'active',
  },
  {
    id: 'inst-3',
    name: 'Demo College of Engineering & Research',
    code: 'DCER-ENG',
    emailDomains: ['dcer.edu', 'college.edu'],
    status: 'active',
  },
  {
    id: 'inst-4',
    name: 'National Polytechnic & Applied Sciences',
    code: 'NPAS-EDU',
    emailDomains: ['npas.ac.in', 'polytech.edu'],
    status: 'active',
  },
];

export const DEMO_VERIFICATION_CODE = 'EDUGEN2026';
