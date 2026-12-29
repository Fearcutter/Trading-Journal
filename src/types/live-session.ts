export interface LiveSession {
  id: string;
  name: string;
  description: string;
  instrument?: string;
  color: string; // tailwind color name e.g. 'blue', 'emerald'
  /** The year folder it's in. Missing = worked out from its trades' dates. */
  year?: number;
  createdAt: string;
  updatedAt: string;
  /** Switched off with "Shared with coach": the coach can't see this session or its trades. */
  hiddenFromCoach?: boolean;
}
