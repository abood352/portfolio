/** The writer's own details, kept in this browser and used to prefill templates. */
export interface Profile {
  name: string;
  job: string;
  company: string;
  mobile: string;
}
const KEY = 'midad-profile';
const EMPTY: Profile = { name: '', job: '', company: '', mobile: '' };

export const profile = {
  get(): Profile {
    try {
      return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>) };
    } catch {
      return EMPTY;
    }
  },
  set(p: Profile) {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* storage unavailable */
    }
  },
};
