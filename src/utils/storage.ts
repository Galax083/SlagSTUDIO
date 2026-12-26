import type { NoteEvent, Pattern, PatternChannelData, ProjectData, StepState } from '../types/daw';

const STORAGE_KEY = 'slagstudio_project_v2';
const LEGACY_STORAGE_KEY = 'slagstudio_project_v1';

export function createEmptySteps(length = 16): StepState[] {
  return Array.from({ length }, () => ({ active: false, velocity: 0.85, pitchOffset: 0 }));
}

export function createEmptyPatternChannel(lengthSteps = 16): PatternChannelData {
  return {
    steps: createEmptySteps(lengthSteps),
    notes: [],
  };
}

export function cloneProject(project: ProjectData): ProjectData {
  return JSON.parse(JSON.stringify(project)) as ProjectData;
}

export function saveProjectToStorage(project: ProjectData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

export function loadProjectFromStorage(): ProjectData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      return validateProjectJson(parsed);
    }
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = validateProjectJson(JSON.parse(legacy) as unknown);
      // Keep user's custom/imported work, but let untouched default demo upgrade to Vinile 88
      if (parsed && parsed.id !== 'proj_notte_milano') {
        return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function validateProjectJson(input: unknown): ProjectData | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Partial<ProjectData>;
  if (
    typeof obj.name !== 'string' ||
    typeof obj.bpm !== 'number' ||
    !Array.isArray(obj.channels) ||
    obj.channels.length === 0 ||
    !Array.isArray(obj.patterns) ||
    obj.patterns.length === 0 ||
    !Array.isArray(obj.playlist) ||
    !obj.master
  ) {
    return null;
  }
  return obj as ProjectData;
}

export function toggleStepInProject(
  project: ProjectData,
  patternId: string,
  channelId: string,
  stepIndex: number
): ProjectData {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    patterns: project.patterns.map((pat) => {
      if (pat.id !== patternId) return pat;
      const existing = pat.channels[channelId] ?? createEmptyPatternChannel(pat.lengthSteps);
      const nextSteps = existing.steps.map((s, idx) =>
        idx === stepIndex ? { ...s, active: !s.active } : s
      );
      return {
        ...pat,
        channels: {
          ...pat.channels,
          [channelId]: {
            ...existing,
            steps: nextSteps,
          },
        },
      };
    }),
  };
}

export function setStepVelocityInProject(
  project: ProjectData,
  patternId: string,
  channelId: string,
  stepIndex: number,
  velocity: number
): ProjectData {
  const clamped = Math.max(0.1, Math.min(1, velocity));
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    patterns: project.patterns.map((pat) => {
      if (pat.id !== patternId) return pat;
      const existing = pat.channels[channelId] ?? createEmptyPatternChannel(pat.lengthSteps);
      const nextSteps = existing.steps.map((s, idx) =>
        idx === stepIndex ? { ...s, velocity: clamped, active: true } : s
      );
      return {
        ...pat,
        channels: {
          ...pat.channels,
          [channelId]: {
            ...existing,
            steps: nextSteps,
          },
        },
      };
    }),
  };
}

export function addNotesToPattern(
  project: ProjectData,
  patternId: string,
  channelId: string,
  newNotes: NoteEvent[]
): ProjectData {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    patterns: project.patterns.map((pat) => {
      if (pat.id !== patternId) return pat;
      const existing = pat.channels[channelId] ?? createEmptyPatternChannel(pat.lengthSteps);
      return {
        ...pat,
        channels: {
          ...pat.channels,
          [channelId]: {
            ...existing,
            notes: [...existing.notes, ...newNotes],
          },
        },
      };
    }),
  };
}

export function removeNoteFromPattern(
  project: ProjectData,
  patternId: string,
  channelId: string,
  noteId: string
): ProjectData {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    patterns: project.patterns.map((pat) => {
      if (pat.id !== patternId) return pat;
      const existing = pat.channels[channelId];
      if (!existing) return pat;
      return {
        ...pat,
        channels: {
          ...pat.channels,
          [channelId]: {
            ...existing,
            notes: existing.notes.filter((n) => n.id !== noteId),
          },
        },
      };
    }),
  };
}

export function updateNoteInPattern(
  project: ProjectData,
  patternId: string,
  channelId: string,
  noteId: string,
  patch: Partial<NoteEvent>
): ProjectData {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    patterns: project.patterns.map((pat) => {
      if (pat.id !== patternId) return pat;
      const existing = pat.channels[channelId];
      if (!existing) return pat;
      return {
        ...pat,
        channels: {
          ...pat.channels,
          [channelId]: {
            ...existing,
            notes: existing.notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
          },
        },
      };
    }),
  };
}

export function duplicatePattern(pattern: Pattern, nextIndex: number): Pattern {
  const copy = JSON.parse(JSON.stringify(pattern)) as Pattern;
  copy.id = `pat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  copy.name = `Pattern ${nextIndex}`;
  return copy;
}

export function resizePatternSteps(pattern: Pattern, newLength: number): Pattern {
  const nextChannels: Record<string, PatternChannelData> = {};
  for (const [chId, chData] of Object.entries(pattern.channels)) {
    const nextSteps = Array.from({ length: newLength }, (_, i) => {
      if (i < chData.steps.length) return { ...chData.steps[i] };
      // When expanding 16 -> 32, mirror cleanly so grooves continue seamlessly
      if (chData.steps.length > 0 && newLength === chData.steps.length * 2) {
        return { ...chData.steps[i % chData.steps.length] };
      }
      return { active: false, velocity: 0.85, pitchOffset: 0 };
    });
    nextChannels[chId] = {
      steps: nextSteps,
      notes: chData.notes.filter((n) => n.startStep < newLength),
    };
  }
  return {
    ...pattern,
    lengthSteps: newLength,
    channels: nextChannels,
  };
}

export function hasAnySolo(channels: { solo: boolean }[]): boolean {
  return channels.some((c) => c.solo);
}

export function isChannelAudible(
  channel: { muted: boolean; solo: boolean },
  anySolo: boolean
): boolean {
  if (anySolo) return channel.solo;
  return !channel.muted;
}
