export interface Institution {
  id: string;
  name: string;
  code: string;
  emailDomains: string[];
  status: 'active' | 'inactive';
}
