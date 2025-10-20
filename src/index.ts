import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import express from 'express';
import exerciseList from './exercise_list.json' with { type: 'json' };
import equipmentEnum from './equipment_enum.json' with { type: 'json' };
import targetMuscleGroupsEnum from './target_muscle_group_enum.json' with { type: 'json' };
import { WORKOUT_WIDGET_HTML, WORKOUT_WIDGET_URI } from './ui/workoutWidget.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

type EquipmentTag =
  | 'bodyweight'
  | 'dumbbells'
  | 'barbell'
  | 'kettlebells'
  | 'machines'
  | 'bands'
  | 'cardio'
  | 'mobility';

type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

type PrimaryGoal =
  | 'strength'
  | 'hypertrophy'
  | 'endurance'
  | 'weight_loss'
  | 'general_fitness';

type FocusArea =
  | 'full_body'
  | 'upper_body'
  | 'lower_body'
  | 'core'
  | 'conditioning'
  | 'mobility';

const workoutRequestShape = {
  experienceLevel: z
    .enum(['beginner', 'intermediate', 'advanced'])
    .describe('Overall training experience.'),
  primaryGoal: z
    .enum(['strength', 'hypertrophy', 'endurance', 'weight_loss', 'general_fitness'])
    .describe('Main training objective.'),
  sessionsPerWeek: z
    .number()
    .int()
    .min(1)
    .max(7)
    .default(3)
    .describe('How many workouts per week the user can do.'),
  sessionLengthMinutes: z
    .number()
    .int()
    .min(20)
    .max(120)
    .default(45)
    .describe('Desired length of each session in minutes.'),
  availableEquipment: z
    .array(z.string())
    .default([])
    .describe('List of available equipment keywords (e.g., dumbbells, bands, bodyweight).'),
  preferredEquipmentOptions: z
    .array(z.string().min(1))
    .default([])
    .describe('Canonical equipment options (from the Kiwi resource) to prioritize in the plan.'),
  targetMuscleGroups: z
    .array(z.string().min(1))
    .default([])
    .describe('Canonical muscle groups (from the Kiwi resource) the plan should emphasize when possible.'),
  preferredFocusAreas: z
    .array(z.enum(['full_body', 'upper_body', 'lower_body', 'core', 'conditioning', 'mobility']))
    .default([])
    .describe('Optional emphasis areas to prioritize across the week.'),
  injuriesOrLimitations: z
    .array(z.string())
    .default([])
    .describe('Any injuries, pain points, or movements to avoid.'),
  workoutLocation: z
    .enum(['gym', 'home', 'outdoor'])
    .default('gym')
    .describe('Typical training environment – informs equipment assumptions.'),
  additionalPreferences: z
    .array(z.string())
    .default([])
    .describe('Any extra notes (e.g., loves kettlebells, needs quiet workouts).'),
  requestedExerciseNames: z
    .array(
      z
        .string()
        .min(2)
        .max(80)
        .describe('Exercise name you would like included in the session. Provide exact catalog strings when possible.')
    )
    .min(6, 'Provide at least six exercise names you want included in the workout.')
    .describe(
      'You MUST decide on six canonical Kiwi exercise names before calling this tool. If the user did not specify exercises, choose the best fits yourself and include them here.'
    )
};

const workoutRequestSchema = z.object(workoutRequestShape);

type WorkoutRequest = z.infer<typeof workoutRequestSchema>;

const warmupShape = z.object({
  name: z.string(),
  duration: z.string()
});

const exerciseShape = z.object({
  id: z.string().optional(),
  name: z.string(),
  sets: z.string().optional(),
  reps: z.string().optional(),
  duration: z.string().optional(),
  tempo: z.string().optional(),
  rest: z.string().optional(),
  notes: z.string().optional(),
  imageUrl: z.string().url().optional()
});

const sessionBlockShape = z.object({
  title: z.string(),
  guidance: z.string().optional(),
  exercises: z.array(exerciseShape)
});

const sessionShape = z.object({
  day: z.string(),
  focus: z.string(),
  focusArea: z.enum(['full_body', 'upper_body', 'lower_body', 'core', 'conditioning', 'mobility']).optional(),
  warmup: z.array(warmupShape).optional(),
  blocks: z.array(sessionBlockShape),
  cooldown: z.array(warmupShape).optional(),
  notes: z.string().optional()
});

const workoutPlanShape = {
  summary: z.string(),
  schedule: z.array(sessionShape),
  guidance: z.array(z.string()),
  _meta: z
    .object({
      requestedExerciseNames: z.array(z.string()),
      resolvedExercises: z.array(
        z.object({
          requestedName: z.string(),
          exerciseId: z.string().optional()
        })
      ),
      unmatchedExerciseNames: z.array(z.string())
    })
    .optional()
};

const workoutPlanSchema = z.object(workoutPlanShape);

type WorkoutPlan = z.infer<typeof workoutPlanSchema>;
type WorkoutPlanMeta = NonNullable<WorkoutPlan['_meta']>;

type ExercisePrescription = {
  sets?: string;
  reps?: string;
  duration?: string;
  tempo?: string;
  rest?: string;
  notes?: string;
};

type ExerciseOption = {
  id: string;
  name: string;
  searchName: string;
  searchNameNormalized: string;
  focus: FocusArea;
  primaryGoal: PrimaryGoal | 'any';
  equipmentTags: EquipmentTag[];
  targetMuscleGroup?: string;
  equipmentDetail?: string;
  media?: {
    imageUrl?: string;
    videoUrl?: string;
  };
  popular?: boolean;
  prescription: ExercisePrescription;
};

type ExerciseMatch = {
  exercise: ExerciseOption;
  score: number;
};

type SessionTemplate = {
  focus: string;
  focusArea: FocusArea;
};

const EQUIPMENT_KEYWORDS: Record<EquipmentTag, string[]> = {
  bodyweight: ['bodyweight', 'body weight', 'no equipment', 'none', 'calisthenics', 'assisted', 'self-assisted'],
  dumbbells: ['dumbbell', 'dumbbells'],
  barbell: ['barbell', 'olympic bar', 'trap bar', 'ez bar'],
  kettlebells: ['kettlebell', 'kb'],
  machines: ['machine', 'gym', 'cable', 'lever', 'smith', 'sled', 'selectorized', 'plate loaded', 'hack squat', 'hammer strength'],
  bands: ['band', 'resistance band', 'mini band', 'loop band'],
  cardio: ['bike', 'treadmill', 'rower', 'erg', 'elliptical', 'ski', 'stepper', 'stair', 'assault', 'airdyne', 'versa', 'jump rope', 'battle rope'],
  mobility: ['yoga mat', 'foam roller', 'mobility', 'stability ball', 'stick', 'roller', 'pilates']
};

type EquipmentEnumRecord = { equipment: string };
type TargetMuscleGroupEnumRecord = { target_muscle_group: string };

function normalizeLookupValue(value: string | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9&/,\s-]+/g, '').replace(/\s+/g, ' ').trim();
}

function expandPreferenceKeys(value: string | undefined): string[] {
  const normalized = normalizeLookupValue(value);
  if (!normalized) {
    return [];
  }

  const keys = new Set<string>([normalized]);
  normalized
    .split(/[,&/]+/)
    .map((segment) => normalizeLookupValue(segment))
    .filter((segment) => segment.length > 0)
    .forEach((segment) => keys.add(segment));

  return Array.from(keys);
}

function buildPreferenceSet(values: string[]): Set<string> {
  const set = new Set<string>();
  values.forEach((value) => {
    expandPreferenceKeys(value).forEach((key) => set.add(key));
  });
  return set;
}

export const CANONICAL_EQUIPMENT_OPTIONS: string[] = Array.from(
  new Set(
    (equipmentEnum as EquipmentEnumRecord[])
      .map((record) => record.equipment?.trim())
      .filter((value): value is string => Boolean(value && value.length))
  )
).sort((a, b) => a.localeCompare(b));

export const CANONICAL_MUSCLE_GROUP_OPTIONS: string[] = Array.from(
  new Set(
    (targetMuscleGroupsEnum as TargetMuscleGroupEnumRecord[])
      .map((record) => record.target_muscle_group?.trim())
      .filter((value): value is string => Boolean(value && value.length))
  )
).sort((a, b) => a.localeCompare(b));

export function mapEquipmentStringsToTags(values: string[]): Set<EquipmentTag> {
  const normalizedTokens = buildPreferenceSet(values);
  const tags = new Set<EquipmentTag>();

  normalizedTokens.forEach((token) => {
    (Object.entries(EQUIPMENT_KEYWORDS) as [EquipmentTag, string[]][]).forEach(([tag, keywords]) => {
      if (keywords.some((keyword) => token.includes(keyword))) {
        tags.add(tag);
      }
    });
  });

  return tags;
}

type RawExerciseRecord = {
  exercise_display_name: string;
  exercise_search_name?: string;
  equipment: string;
  target_muscle_group: string;
  larg_img_1?: string;
  video_src?: string;
  popular?: boolean;
};

const rawExerciseRecords = (exerciseList as RawExerciseRecord[]).filter(
  (record) => typeof record.exercise_display_name === 'string' && record.exercise_display_name.trim().length > 0
);

const EXERCISE_ID_SANITIZE_PATTERN = /[^a-z0-9]+/g;
const SLUG_COLLAPSE_PATTERN = /-{2,}/g;

function slugifyExerciseName(name: string): string {
  const sanitized = name
    .toLowerCase()
    .replace(EXERCISE_ID_SANITIZE_PATTERN, '-')
    .replace(SLUG_COLLAPSE_PATTERN, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return sanitized || 'exercise';
}

const generatedSlugCounts = new Map<string, number>();

function uniqueExerciseId(name: string): string {
  const base = slugifyExerciseName(name);
  const count = generatedSlugCounts.get(base) ?? 0;
  generatedSlugCounts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

const FOCUS_RULES: { focus: FocusArea; patterns: RegExp[] }[] = [
  {
    focus: 'conditioning',
    patterns: [
      /cardio/,
      /conditioning/,
      /burpee/,
      /jump(ing)?\s+jack/,
      /mountain\s+climber/,
      /sprint/,
      /run/,
      /row/,
      /erg/,
      /bike/,
      /cycling/,
      /jump\s*rope/,
      /battle\s+rope/,
      /skater/,
      /high\s+knees/,
      /lateral\s+shuffle/
    ]
  },
  {
    focus: 'mobility',
    patterns: [
      /stretch/,
      /mobility/,
      /flexibility/,
      /yoga/,
      /opener/,
      /dislocate/,
      /thoracic/,
      /pigeon/,
      /cat-?cow/,
      /rotation/,
      /prayer/,
      /foam\s+roll/,
      /world'?s\s+greatest/
    ]
  },
  {
    focus: 'core',
    patterns: [
      /core/,
      /ab/,
      /oblique/,
      /plank/,
      /hollow/,
      /crunch/,
      /sit[-\s]?up/,
      /pallof/,
      /anti-rotation/,
      /dead\s+bug/,
      /leg\s+raise/,
      /flutter/,
      /v-?up/,
      /dragon\s+flag/
    ]
  },
  {
    focus: 'lower_body',
    patterns: [
      /lower/,
      /leg/,
      /glute/,
      /quad/,
      /hamstring/,
      /calf/,
      /hip/,
      /thigh/,
      /squat/,
      /lunge/,
      /hinge/,
      /deadlift/,
      /step[-\s]?up/,
      /split\s+squat/,
      /leg\s+press/,
      /extension/,
      /curl/,
      /bridge/,
      /thrust/
    ]
  },
  {
    focus: 'upper_body',
    patterns: [
      /upper/,
      /chest/,
      /shoulder/,
      /deltoid/,
      /tricep/,
      /bicep/,
      /back/,
      /row/,
      /press/,
      /pull/,
      /push-?up/,
      /dip/,
      /fly/,
      /lat/,
      /pec/,
      /curl/,
      /extension/,
      /raise/,
      /pullover/,
      /face\s+pull/,
      /chin[-\s]?up/,
      /pull[-\s]?up/
    ]
  },
  {
    focus: 'full_body',
    patterns: [/full\s+body/, /total\s+body/, /whole\s+body/, /complex/, /clean\s+and\s+press/]
  }
];

function deriveFocusArea(record: RawExerciseRecord): FocusArea {
  const target = record.target_muscle_group?.toLowerCase() ?? '';
  const search = (record.exercise_search_name ?? record.exercise_display_name).toLowerCase();
  const combined = `${target} ${search}`;

  for (const rule of FOCUS_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(combined))) {
      return rule.focus;
    }
  }

  if (target.includes('lower')) {
    return 'lower_body';
  }

  if (target.includes('upper')) {
    return 'upper_body';
  }

  if (target.includes('core') || target.includes('ab')) {
    return 'core';
  }

  if (target.includes('mobility') || target.includes('flexibility')) {
    return 'mobility';
  }

  return 'full_body';
}

const EQUIPMENT_RULES: { tag: EquipmentTag; patterns: RegExp[] }[] = [
  {
    tag: 'bodyweight',
    patterns: [/bodyweight/, /body\s*weight/, /none/, /no\s+equipment/, /floor/, /mat/]
  },
  {
    tag: 'dumbbells',
    patterns: [/dumbbell/, /db\b/]
  },
  {
    tag: 'barbell',
    patterns: [/barbell/, /bb\b/, /straight\s+bar/, /ez[-\s]?bar/, /trap\s+bar/, /oly\s+bar/]
  },
  {
    tag: 'kettlebells',
    patterns: [/kettlebell/, /kb\b/]
  },
  {
    tag: 'machines',
    patterns: [
      /machine/,
      /cable/,
      /lever/,
      /smith/,
      /selectorized/,
      /plate[-\s]?loaded/,
      /pulley/,
      /hammer\s+strength/,
      /leg\s+press/,
      /hack\s+squat/,
      /sled/,
      /bench/
    ]
  },
  {
    tag: 'bands',
    patterns: [/band/, /resistance\s+band/, /mini[-\s]?band/, /tube/, /loop/]
  },
  {
    tag: 'cardio',
    patterns: [
      /treadmill/,
      /bike/,
      /rower/,
      /erg/,
      /ski/,
      /elliptical/,
      /stair/,
      /stepper/,
      /assault/,
      /airdyne/,
      /versa/,
      /jump\s*rope/,
      /battle\s+rope/,
      /sled/,
      /sprint/
    ]
  },
  {
    tag: 'mobility',
    patterns: [/foam/, /mobility/, /stretch/, /stick/, /roller/, /yoga/, /pilates/]
  }
];

function deriveEquipmentTags(record: RawExerciseRecord, focus: FocusArea): EquipmentTag[] {
  const sourceValue = record.equipment?.toLowerCase() ?? '';
  const tags = new Set<EquipmentTag>();

  const tokens = sourceValue
    .split(/[,/]| and |\\+|;|\|/)
    .map((token) => token.trim())
    .filter(Boolean);

  const textCandidates = tokens.length ? tokens : sourceValue ? [sourceValue] : [];
  const searchName = (record.exercise_search_name ?? record.exercise_display_name).toLowerCase();
  textCandidates.push(searchName);

  for (const rule of EQUIPMENT_RULES) {
    if (textCandidates.some((text) => rule.patterns.some((pattern) => pattern.test(text)))) {
      tags.add(rule.tag);
    }
  }

  if (!tags.size) {
    if (focus === 'conditioning') {
      tags.add('cardio');
    } else if (focus === 'mobility') {
      tags.add('mobility');
    }
  }

  if (!tags.size) {
    tags.add('bodyweight');
  }

  return Array.from(tags);
}

function derivePrimaryGoal(focus: FocusArea): PrimaryGoal | 'any' {
  if (focus === 'conditioning') {
    return 'endurance';
  }

  if (focus === 'mobility') {
    return 'general_fitness';
  }

  return 'any';
}

const DEFAULT_PRESCRIPTIONS: Record<FocusArea, ExercisePrescription> = {
  full_body: { sets: '3', reps: '8-12', rest: '90s' },
  upper_body: { sets: '4', reps: '8-12', rest: '90s' },
  lower_body: { sets: '4', reps: '8-12', rest: '90s' },
  core: { sets: '3', reps: '12-15', rest: '45s' },
  conditioning: { duration: '3 rounds of 60s work / 30s rest', rest: '60s' },
  mobility: { duration: '2-3 min flow', notes: 'Move smoothly and breathe through each position.' }
};

const EQUIPMENT_MODIFIER_TOKENS = new Set([
  'dumbbell',
  'dumbbells',
  'barbell',
  'kettlebell',
  'kettlebells',
  'bodyweight',
  'machine',
  'lever',
  'smith',
  'band',
  'bands',
  'cable',
  'sled',
  'trx',
  'trx®',
  'medicine',
  'ball',
  'weighted',
  'assisted'
]);

const POPULAR_EXERCISE_IDS = new Set<string>([
  'barbell-back-squat',
  'front-squat',
  'zercher-squat',
  'goblet-squat',
  'split-squat',
  'bulgarian-split-squat',
  'reverse-lunge',
  'walking-lunge',
  'romanian-deadlift',
  'deadlift',
  'sumo-deadlift',
  'hip-thrust',
  'barbell-hip-thrust',
  'glute-bridge',
  'trap-bar-deadlift',
  'kettlebell-swing',
  'leg-press',
  'step-up',
  'calf-raise',
  'bench-press',
  'barbell-bench-press',
  'incline-bench-press',
  'decline-bench-press',
  'dumbbell-bench-press',
  'push-up',
  'chest-fly',
  'dumbbell-fly',
  'cable-crossover',
  'overhead-press',
  'military-press',
  'shoulder-press',
  'arnold-press',
  'lateral-raise',
  'reverse-fly',
  'face-pull',
  'upright-row',
  'pull-up',
  'chin-up',
  'lat-pulldown',
  'bent-over-row',
  'single-arm-row',
  'seated-cable-row',
  't-bar-row',
  'landmine-row',
  'hammer-curl',
  'barbell-curl',
  'dumbbell-curl',
  'triceps-pushdown',
  'skullcrusher',
  'dip',
  'bench-dip',
  'plank-hold',
  'side-plank',
  'hollow-body-hold',
  'russian-twist',
  'hanging-leg-raise',
  'bicycle-crunch',
  'mountain-climber',
  'burpee',
  'battle-rope',
  'sled-push',
  'farmer-carry',
  'kettlebell-clean',
  'kettlebell-press',
  'kettlebell-snatch',
  'medicine-ball-slam',
  'box-jump',
  'jump-squat',
  'broad-jump'
]);

function buildPrescription(focus: FocusArea, targetGroup?: string): ExercisePrescription {
  const base = { ...DEFAULT_PRESCRIPTIONS[focus] };

  if (targetGroup && targetGroup.trim().length > 0) {
    base.notes = base.notes
      ? `${base.notes} Target: ${targetGroup}.`
      : `Target: ${targetGroup}.`;
  }

  return base;
}

export const exerciseLibrary: ExerciseOption[] = rawExerciseRecords.map((record) => {
  const displayName = record.exercise_display_name.trim();
  const searchName = (record.exercise_search_name ?? record.exercise_display_name).trim();
  const focus = deriveFocusArea(record);
  const targetGroup = record.target_muscle_group?.trim() || undefined;
  const equipmentTags = deriveEquipmentTags(record, focus);
  const primaryGoal = derivePrimaryGoal(focus);
  const id = uniqueExerciseId(searchName);

  const isPopular = record.popular === true;

  return {
    id,
    name: displayName,
    searchName,
    searchNameNormalized: searchName.toLowerCase(),
    focus,
    primaryGoal,
    equipmentTags,
    targetMuscleGroup: targetGroup,
    equipmentDetail: record.equipment?.trim() || undefined,
    media: {
      imageUrl: record.larg_img_1?.trim() || undefined,
      videoUrl: record.video_src?.trim() || undefined
    },
    popular: isPopular,
    prescription: buildPrescription(focus, targetGroup)
  };
});

const EXERCISES_BY_ID = new Map<string, ExerciseOption>(
  exerciseLibrary.map((exercise) => [exercise.id, exercise])
);

const POPULAR_EXERCISES_PAYLOAD = exerciseLibrary
  .filter((exercise) => exercise.popular)
  .map((exercise) => ({
    exerciseName: exercise.searchName
  }))
  .sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));

export function normalizeEquipment(input: WorkoutRequest): Set<EquipmentTag> {
  const normalized = new Set<EquipmentTag>();

  const combinedEquipmentInputs = [...input.availableEquipment, ...(input.preferredEquipmentOptions ?? [])];
  const lowerEquipment = combinedEquipmentInputs.map((item) => item.toLowerCase());

  for (const [tag, keywords] of Object.entries(EQUIPMENT_KEYWORDS) as [EquipmentTag, string[]][]) {
    if (
      lowerEquipment.some((item) =>
        keywords.some((keyword) => item.includes(keyword))
      )
    ) {
      normalized.add(tag);
    }
  }

  if (normalized.size === 0) {
    normalized.add('bodyweight');
  }

  if (input.workoutLocation === 'gym') {
    normalized.add('machines');
  }

  mapEquipmentStringsToTags(input.preferredEquipmentOptions ?? []).forEach((tag) => normalized.add(tag));

  return normalized;
}

type PreferredExerciseSelector = (focus: FocusArea, count: number) => ExerciseOption[];

type PlanPreferences = {
  equipment: Set<string>;
  muscleGroups: Set<string>;
};

export function buildPlanPreferences(request: WorkoutRequest): PlanPreferences {
  return {
    equipment: buildPreferenceSet(request.preferredEquipmentOptions ?? []),
    muscleGroups: buildPreferenceSet(request.targetMuscleGroups ?? [])
  };
}

function preferenceScore(exercise: ExerciseOption, planPreferences?: PlanPreferences): number {
  let score = 0;

  if (planPreferences) {
    if (planPreferences.muscleGroups.size) {
      const muscleKeys = expandPreferenceKeys(exercise.targetMuscleGroup);
      if (muscleKeys.some((key) => planPreferences.muscleGroups.has(key))) {
        score += 4;
      }
    }

    if (planPreferences.equipment.size) {
      const equipmentKeys = expandPreferenceKeys(exercise.equipmentDetail);
      if (equipmentKeys.some((key) => planPreferences.equipment.has(key))) {
        score += 3;
      }
    }
  }

  if (exercise.popular) {
    score += 5;
  }

  return score;
}

export function selectExercises(
  focusArea: FocusArea,
  primaryGoal: PrimaryGoal,
  equipment: Set<EquipmentTag>,
  count: number,
  preferredSelector?: PreferredExerciseSelector,
  planPreferences?: PlanPreferences
) {
  const matches = exerciseLibrary.filter((exercise) => {
    if (exercise.focus !== focusArea) {
      return false;
    }

    if (exercise.primaryGoal !== 'any' && exercise.primaryGoal !== primaryGoal) {
      return false;
    }

    return exercise.equipmentTags.some((tag) => equipment.has(tag));
  });

  const fallback = exerciseLibrary.filter((exercise) => exercise.focus === focusArea);
  const equipmentFallback = exerciseLibrary.filter((exercise) =>
    exercise.equipmentTags.some((tag) => equipment.has(tag))
  );

  const preferred = preferredSelector ? preferredSelector(focusArea, count) : [];
  const selection: ExerciseOption[] = preferred.slice(0, count);

  if (selection.length >= count) {
    return selection;
  }

  let availableBase: ExerciseOption[];

  if (matches.length > 0) {
    availableBase = matches;
  } else if (equipmentFallback.length > 0) {
    availableBase = equipmentFallback;
  } else if (fallback.length > 0) {
    availableBase = fallback;
  } else {
    availableBase = exerciseLibrary;
  }

  const available = availableBase.length > 0 ? availableBase : exerciseLibrary;
  const prioritized = available
    .slice()
    .sort((a, b) => {
      const prefDelta = preferenceScore(b, planPreferences) - preferenceScore(a, planPreferences);
      if (prefDelta !== 0) {
        return prefDelta;
      }
      return a.name.localeCompare(b.name);
    });

  for (let i = 0; selection.length < count && prioritized.length > 0; i += 1) {
    const candidate = prioritized[i % prioritized.length];
    if (selection.some((existing) => (existing.id || existing.name) === (candidate.id || candidate.name))) {
      continue;
    }
    selection.push(candidate);
  }

  return selection;
}

function uniqueExercises(exercises: ExerciseOption[]): ExerciseOption[] {
  const seen = new Set<string>();
  const unique: ExerciseOption[] = [];

  exercises.forEach((exercise) => {
    if (!seen.has(exercise.id)) {
      seen.add(exercise.id);
      unique.push(exercise);
    }
  });

  return unique;
}

export function ensureExercisesHaveImages(
  exercises: ExerciseOption[],
  focus: FocusArea,
  count: number,
  equipment: Set<EquipmentTag>
): ExerciseOption[] {
  const withImages = exercises.filter((exercise) => Boolean(exercise.media?.imageUrl));

  if (withImages.length >= count) {
    return withImages.slice(0, count);
  }

  const needed = count - withImages.length;
  const candidates = exerciseLibrary
    .filter((exercise) => {
      if (!exercise.media?.imageUrl) {
        return false;
      }
      if (withImages.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      if (exercise.focus !== focus) {
        return false;
      }
      if (!exercise.equipmentTags.some((tag) => equipment.has(tag))) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const popDelta = Number(Boolean(b.popular)) - Number(Boolean(a.popular));
      if (popDelta !== 0) {
        return popDelta;
      }
      return a.name.localeCompare(b.name);
    });

  const extras: ExerciseOption[] = candidates.slice(0, needed);

  if (withImages.length + extras.length >= count) {
    return [...withImages, ...extras].slice(0, count);
  }

  const remainingNeeded = count - (withImages.length + extras.length);

  const focusMatches = exerciseLibrary
    .filter((exercise) => {
      if (!exercise.media?.imageUrl) {
        return false;
      }
      if (exercise.focus !== focus) {
        return false;
      }
      if (withImages.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      if (extras.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const popDelta = Number(Boolean(b.popular)) - Number(Boolean(a.popular));
      if (popDelta !== 0) {
        return popDelta;
      }
      return a.name.localeCompare(b.name);
    });

  const fallbackExtras = focusMatches.slice(0, remainingNeeded);

  if (withImages.length + extras.length + fallbackExtras.length >= count) {
    return [...withImages, ...extras, ...fallbackExtras].slice(0, count);
  }

  const finalNeeded = count - (withImages.length + extras.length + fallbackExtras.length);

  const anyImage = exerciseLibrary
    .filter((exercise) => {
      if (!exercise.media?.imageUrl) {
        return false;
      }
      if (withImages.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      if (extras.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      if (fallbackExtras.some((existing) => existing.id === exercise.id)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const popDelta = Number(Boolean(b.popular)) - Number(Boolean(a.popular));
      if (popDelta !== 0) {
        return popDelta;
      }
      return a.name.localeCompare(b.name);
    });

  const finalExtras = anyImage.slice(0, finalNeeded);

  return [...withImages, ...extras, ...fallbackExtras, ...finalExtras].slice(0, count);
}

const GLOBAL_BUCKET_KEY = '__global__' as const;

type FocusBucketKey = FocusArea | typeof GLOBAL_BUCKET_KEY;

function createPreferredExerciseSelector(
  selectedExercises: ExerciseOption[] | undefined
): PreferredExerciseSelector | undefined {
  if (!selectedExercises || selectedExercises.length === 0) {
    return undefined;
  }

  const baseBuckets: [FocusBucketKey, ExerciseOption[]][] = [
    ['full_body', []],
    ['upper_body', []],
    ['lower_body', []],
    ['core', []],
    ['conditioning', []],
    ['mobility', []],
    [GLOBAL_BUCKET_KEY, []]
  ];

  const buckets = new Map<FocusBucketKey, ExerciseOption[]>(baseBuckets);
  const used = new Set<string>();

  const pushToBucket = (key: FocusBucketKey, exercise: ExerciseOption) => {
    const bucket = buckets.get(key);
    if (!bucket) {
      buckets.set(key, [exercise]);
      return;
    }
    bucket.push(exercise);
  };

  selectedExercises.forEach((exercise) => {
    pushToBucket(exercise.focus, exercise);
    pushToBucket(GLOBAL_BUCKET_KEY, exercise);
  });

  const totalSelections = selectedExercises.length;
  if (totalSelections === 0) {
    return undefined;
  }

  const takeFromBucket = (key: FocusBucketKey, targetCount: number, picks: ExerciseOption[]) => {
    const bucket = buckets.get(key);
    if (!bucket || bucket.length === 0) {
      return;
    }

    while (bucket.length > 0 && picks.length < targetCount) {
      const candidate = bucket.shift();
      if (!candidate) {
        break;
      }
      if (used.has(candidate.id)) {
        continue;
      }
      used.add(candidate.id);
      picks.push(candidate);
    }
  };

  return (focusArea: FocusArea, targetCount: number) => {
    const picks: ExerciseOption[] = [];
    takeFromBucket(focusArea, targetCount, picks);

    if (picks.length < targetCount) {
      takeFromBucket(GLOBAL_BUCKET_KEY, targetCount, picks);
    }

    return picks.slice(0, targetCount);
  };
}

type GoalPreference = PrimaryGoal | 'any' | undefined;

type RequestedExerciseResolution = {
  matched: ExerciseOption[];
  unmatched: string[];
  details: Array<{
    requestedName: string;
    matched?: ExerciseOption;
    score?: number;
    duplicate?: boolean;
    attemptIndex?: number;
  }>;
};

export function scoreExercisesForCandidate(options: {
  name: string;
  limit: number;
  focusFilter?: Set<FocusArea>;
  primaryGoal?: GoalPreference;
  equipmentFilter?: Set<EquipmentTag>;
  equipmentDetailFilter?: Set<string>;
  targetMuscleGroupFilter?: Set<string>;
}): ExerciseMatch[] {
  const normalizedQuery = options.name.toLowerCase().trim();
  const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const coreTokens = queryTokens.filter((token) => !EQUIPMENT_MODIFIER_TOKENS.has(token));
  const coreQuery = coreTokens.join(' ').trim();

  const candidates = exerciseLibrary;

  const scored = candidates.map((exercise) => {
    let score = 1;

    let alignmentBonus = 0;

    if (normalizedQuery.length) {
      const searchName = exercise.searchNameNormalized;
      const displayName = exercise.name.toLowerCase();
      if (searchName === normalizedQuery) {
        score += 10;
      } else if (searchName.includes(normalizedQuery)) {
        score += 5;
      }

      queryTokens.forEach((token) => {
        if (token.length > 1 && searchName.includes(token)) {
          score += 2;
        }
      });

      if (coreQuery.length >= 3) {
        if (searchName.includes(coreQuery)) {
          score += 6;
          alignmentBonus += 6;
        } else if (displayName.includes(coreQuery)) {
          score += 4;
          alignmentBonus += 4;
        }
      }
    }

    if (normalizedQuery.length) {
      const targetGroup = exercise.targetMuscleGroup?.toLowerCase() ?? '';
      const equipmentDetail = exercise.equipmentDetail?.toLowerCase() ?? '';
      const displayName = exercise.name.toLowerCase();

      if (targetGroup.includes(normalizedQuery)) {
        score += 3;
      }

      if (equipmentDetail.includes(normalizedQuery)) {
        score += 1;
      }

      queryTokens.forEach((token) => {
        if (token.length > 1 && targetGroup.includes(token)) {
          score += 1;
        }

        if (token.length > 1 && equipmentDetail.includes(token)) {
          score += 1;
        }

        if (token.length > 1 && displayName.includes(token)) {
          score += 1;
        }
      });
    }

    if (options.focusFilter && options.focusFilter.has(exercise.focus)) {
      score += 4;
    }

    const targetGoal = options.primaryGoal;
    if (targetGoal) {
      if (exercise.primaryGoal === targetGoal) {
        score += 3;
      } else if (exercise.primaryGoal === 'any') {
        score += 1;
      }
    }

    if (options.targetMuscleGroupFilter && options.targetMuscleGroupFilter.size > 0) {
      const muscleKeys = expandPreferenceKeys(exercise.targetMuscleGroup);
      if (muscleKeys.some((key) => options.targetMuscleGroupFilter?.has(key))) {
        score += 6;
      }
    }

    if (options.equipmentDetailFilter && options.equipmentDetailFilter.size > 0) {
      const equipmentKeys = expandPreferenceKeys(exercise.equipmentDetail);
      if (equipmentKeys.some((key) => options.equipmentDetailFilter?.has(key))) {
        score += 4;
      }
    }

    if (options.equipmentFilter && options.equipmentFilter.size > 0) {
      const matches = exercise.equipmentTags.filter((tag) => options.equipmentFilter?.has(tag)).length;
      score += matches;
    }

    if (exercise.popular) {
      score += 5;
    }

    score += alignmentBonus;

    return { exercise, score };
  });

  scored.sort((a, b) => {
    if (b.score === a.score) {
      return a.exercise.name.localeCompare(b.exercise.name);
    }
    return b.score - a.score;
  });

  return scored.slice(0, options.limit).map(({ exercise, score }) => ({ exercise, score }));
}

export function resolveRequestedExercises(request: WorkoutRequest): RequestedExerciseResolution {
  const equipmentFilter = normalizeEquipment(request);
  const planPreferences = buildPlanPreferences(request);
  const focusFilter = request.preferredFocusAreas.length
    ? new Set<FocusArea>(request.preferredFocusAreas)
    : undefined;

  const usedIdentifiers = new Set<string>();
  const matched: ExerciseOption[] = [];
  const unmatched: string[] = [];
  const details: RequestedExerciseResolution['details'] = [];

  request.requestedExerciseNames.forEach((requestedName) => {
    const attemptConfigs: Array<{
      focusFilter?: Set<FocusArea>;
      equipmentFilter?: Set<EquipmentTag>;
      equipmentDetailFilter?: Set<string>;
      targetMuscleGroupFilter?: Set<string>;
    }> = [
      {
        focusFilter,
        equipmentFilter,
        equipmentDetailFilter: planPreferences.equipment,
        targetMuscleGroupFilter: planPreferences.muscleGroups
      },
      {
        equipmentFilter,
        equipmentDetailFilter: planPreferences.equipment,
        targetMuscleGroupFilter: planPreferences.muscleGroups
      },
      {
        focusFilter,
        targetMuscleGroupFilter: planPreferences.muscleGroups
      },
      {}
    ];

    let matches: ExerciseMatch[] = [];
    let attemptIndex = 0;

    for (const config of attemptConfigs) {
      matches = scoreExercisesForCandidate({
        name: requestedName,
        limit: 5,
        focusFilter: config.focusFilter,
        primaryGoal: request.primaryGoal,
        equipmentFilter: config.equipmentFilter,
        equipmentDetailFilter: config.equipmentDetailFilter,
        targetMuscleGroupFilter: config.targetMuscleGroupFilter
      });

      if (matches.length) {
        break;
      }

      attemptIndex += 1;
    }

    let chosen: ExerciseOption | undefined;
    let duplicate = false;
    for (const match of matches) {
      if (!usedIdentifiers.has(match.exercise.id)) {
        chosen = match.exercise;
        usedIdentifiers.add(match.exercise.id);
        details.push({ requestedName, matched: match.exercise, score: match.score, duplicate, attemptIndex });
        break;
      }
    }

    if (!chosen && matches.length > 0) {
      // Accept top match even if duplicate so the request is honored.
      chosen = matches[0].exercise;
      duplicate = true;
      details.push({ requestedName, matched: chosen, score: matches[0].score, duplicate, attemptIndex });
    }

    if (chosen) {
      matched.push(chosen);
    } else {
      unmatched.push(requestedName);
      details.push({ requestedName });
    }
  });

  return { matched, unmatched, details };
}

function buildSessionTemplates(
  request: WorkoutRequest
): SessionTemplate[] {
  const baseFocusAreas = request.preferredFocusAreas.length
    ? request.preferredFocusAreas
    : deriveDefaultFocusAreas(request.sessionsPerWeek, request.primaryGoal);

  const scheduled: FocusArea[] = Array.from({ length: request.sessionsPerWeek }, (_, index) =>
    baseFocusAreas[index % baseFocusAreas.length]
  );

  return scheduled.map((focusArea, index) => ({
    focus: describeFocusArea(focusArea, index),
    focusArea
  }));
}

function deriveDefaultFocusAreas(
  sessionsPerWeek: number,
  primaryGoal: PrimaryGoal
): FocusArea[] {
  if (sessionsPerWeek <= 1) {
    return ['full_body'];
  }

  if (sessionsPerWeek === 2) {
    return ['upper_body', 'lower_body'];
  }

  if (sessionsPerWeek === 3) {
    return ['full_body', 'lower_body', primaryGoal === 'endurance' ? 'conditioning' : 'upper_body'];
  }

  if (sessionsPerWeek === 4) {
    const template: FocusArea[] = ['upper_body', 'lower_body', 'conditioning', 'full_body'];
    return template;
  }

  const extendedTemplate: FocusArea[] = [
    'upper_body',
    'lower_body',
    'conditioning',
    'core',
    'full_body',
    'mobility'
  ];
  return extendedTemplate.slice(0, sessionsPerWeek);
}

function describeFocusArea(focus: FocusArea, index: number): string {
  const mapping: Record<FocusArea, string> = {
    full_body: 'Full Body Strength & Power',
    upper_body: 'Upper Body Strength',
    lower_body: 'Lower Body Power',
    core: 'Core Stability & Anti-Rotation',
    conditioning: 'Conditioning & Energy Systems',
    mobility: 'Mobility & Recovery'
  };

  const label = mapping[focus];
  return `${label}${focus === 'full_body' ? ` #${index + 1}` : ''}`;
}

function warmupForFocus(focusArea: FocusArea, experience: ExperienceLevel) {
  const baseWarmup = [
    { name: 'Light Cardio', duration: '5 min' },
    { name: 'Dynamic Mobility Flow', duration: '5 min' }
  ];

  if (focusArea === 'conditioning') {
    baseWarmup[0] = { name: 'Progressive Cardio Build', duration: '6 min' };
  }

  if (focusArea === 'mobility') {
    return [
      { name: 'Breathing Reset', duration: '3 min' },
      { name: 'Full-Body Mobility Flow', duration: '12 min' }
    ];
  }

  if (experience === 'advanced') {
    baseWarmup.push({ name: 'Primer Sets', duration: '5 min' });
  }

  return baseWarmup;
}

function cooldownForFocus(focusArea: FocusArea) {
  if (focusArea === 'conditioning') {
    return [
      { name: 'Walk/Easy Spin', duration: '3-5 min' },
      { name: 'Full-Body Stretch', duration: '5 min' }
    ];
  }

  if (focusArea === 'mobility') {
    return [
      { name: 'Box Breathing', duration: '3 min' },
      { name: 'Lower Spine Decompression', duration: '4 min' }
    ];
  }

  return [
    { name: 'Parasympathetic Breathing', duration: '3 min' },
    { name: 'Targeted Stretching', duration: '5 min' }
  ];
}

function createSessionBlock(
  focus: FocusArea,
  goal: PrimaryGoal,
  equipment: Set<EquipmentTag>,
  request: WorkoutRequest,
  preferredSelector?: PreferredExerciseSelector,
  planPreferences?: PlanPreferences,
  forcedExercises?: ExerciseOption[]
) {
  const forced = forcedExercises ? uniqueExercises(forcedExercises) : [];
  const baseCount = Math.max(6, forced.length);
  const forcedIds = new Set(forced.map((exercise) => exercise.id));

  let anchorExercises: ExerciseOption[];

  if (forced.length > 0) {
    anchorExercises = [...forced];

    if (anchorExercises.length < baseCount) {
      const needed = baseCount - anchorExercises.length;
      const fillers = selectExercises(focus, goal, equipment, needed, preferredSelector, planPreferences).filter(
        (exercise) => !forcedIds.has(exercise.id)
      );
      anchorExercises = [...anchorExercises, ...fillers];
    }
  } else {
    anchorExercises = selectExercises(focus, goal, equipment, baseCount, preferredSelector, planPreferences);
  }

  const exercisesWithImages = ensureExercisesHaveImages(anchorExercises, focus, baseCount, equipment);

  const blockTitle =
    goal === 'strength'
      ? 'Main Strength Work'
      : goal === 'hypertrophy'
        ? 'Hypertrophy Volume Block'
        : goal === 'endurance'
          ? 'Endurance Intervals'
          : goal === 'weight_loss'
            ? 'Metabolic Conditioning Block'
            : 'Primary Training Block';

  const blockGuidance =
    focus === 'conditioning'
      ? 'Aim to keep heart rate in appropriate zone; manage recovery throughout.'
      : focus === 'mobility'
        ? 'Move smoothly and focus on breath-led range of motion.'
        : 'Progress loads or difficulty weekly when technique feels solid.';

  const exercises = exercisesWithImages.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    ...exercise.prescription,
    notes: combineNotes(exercise.prescription.notes, request.injuriesOrLimitations),
    imageUrl: exercise.media?.imageUrl
  }));

  return {
    title: blockTitle,
    guidance: blockGuidance,
    exercises
  };
}

function combineNotes(
  baseNotes: string | undefined,
  limitations: string[]
): string | undefined {
  if (!limitations.length) {
    return baseNotes;
  }

  const cautionNote = `Modify as needed around: ${limitations.join(', ')}.`;

  if (baseNotes && baseNotes.length) {
    return `${baseNotes} ${cautionNote}`.trim();
  }

  return cautionNote;
}

function optionalFinisher(
  request: WorkoutRequest,
  focus: FocusArea,
  equipment: Set<EquipmentTag>,
  preferredSelector?: PreferredExerciseSelector,
  planPreferences?: PlanPreferences
) {
  return undefined;
}

function buildSchedule(
  request: WorkoutRequest,
  preferredSelector?: PreferredExerciseSelector,
  forcedExercises?: ExerciseOption[]
): WorkoutPlan['schedule'] {
  const templates = buildSessionTemplates(request);
  const equipment = normalizeEquipment(request);
  const planPreferences = buildPlanPreferences(request);
  const template = templates[0];

  if (!template) {
    return [];
  }

  const forced = forcedExercises ? uniqueExercises(forcedExercises) : [];

  const sessionTemplate = forced.length
    ? {
        focus: forced.length > 0 ? 'Custom Requested Session' : template.focus,
        focusArea: 'full_body' as FocusArea
      }
    : template;

  const warmup = warmupForFocus(sessionTemplate.focusArea, request.experienceLevel);
  const mainBlock = createSessionBlock(
    sessionTemplate.focusArea,
    request.primaryGoal,
    equipment,
    request,
    preferredSelector,
    planPreferences,
    forced
  );
  const finisher = optionalFinisher(
    request,
    sessionTemplate.focusArea,
    equipment,
    preferredSelector,
    planPreferences
  );

  const blocks = finisher ? [mainBlock, finisher] : [mainBlock];

  return [
    {
      day: 'Session 1',
      focus: sessionTemplate.focus,
      focusArea: sessionTemplate.focusArea,
      warmup,
      blocks,
      cooldown: cooldownForFocus(sessionTemplate.focusArea),
      notes: buildSessionNotes(sessionTemplate.focusArea, request)
    }
  ];
}

function buildSessionNotes(focus: FocusArea, request: WorkoutRequest): string {
  const emphasis = {
    full_body: 'Rotate primary lifts weekly to keep stimulus fresh.',
    upper_body: 'Prioritize scapular control on all pushing and pulling.',
    lower_body: 'Drive through mid-foot and keep tempo controlled.',
    core: 'Maintain tension; quality reps outweigh quantity.',
    conditioning: 'Monitor RPE and keep breathing rhythmic.',
    mobility: 'Stay within pain-free range and breathe into new positions.'
  }[focus];

  const preferenceNote = request.additionalPreferences.length
    ? `Preferences noted: ${request.additionalPreferences.join(', ')}.`
    : '';

  return [emphasis, preferenceNote].filter(Boolean).join(' ');
}

function craftGuidance(request: WorkoutRequest): string[] {
  const baseGuidance = [
    'Log weights, reps, or perceived effort each session to quantify progress.',
    'Sleep 7-9 hours and aim for 1g of protein per pound of target bodyweight for recovery.'
  ];

  if (request.primaryGoal === 'strength') {
    baseGuidance.push('Work in the 3-6 rep range for main lifts and leave 1-2 reps in reserve.');
  }

  if (request.primaryGoal === 'weight_loss') {
    baseGuidance.push('Keep rest periods honest and add easy-state cardio on off days when possible.');
  }

  if (request.injuriesOrLimitations.length) {
    baseGuidance.push(`Stay pain-free and substitute exercises that aggravate: ${request.injuriesOrLimitations.join(', ')}.`);
  }

  return baseGuidance;
}

const GOAL_SUMMARY_COPY: Record<PrimaryGoal, string> = {
  strength: 'Strength Builder',
  hypertrophy: 'Muscle Builder',
  endurance: 'Endurance Session',
  weight_loss: 'Metabolic Circuit',
  general_fitness: 'Feel-Good Workout'
};

const FOCUS_AREA_PREFIX: Record<FocusArea, string> = {
  full_body: 'Full-Body',
  upper_body: 'Upper-Body',
  lower_body: 'Lower-Body',
  core: 'Core-Focused',
  conditioning: 'Conditioning',
  mobility: 'Mobility'
};

function toTitleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function sanitizeFocusLabel(label: string): string {
  const withoutHash = label.replace(/\s*#\d+$/, '').trim();
  if (!withoutHash.length) {
    return '';
  }

  if (/custom requested/i.test(withoutHash)) {
    return 'Custom';
  }

  const withoutSessionWord = withoutHash.replace(/session/i, '').trim();
  return withoutSessionWord.length ? withoutSessionWord : withoutHash;
}

function buildPlanSummary(
  request: WorkoutRequest,
  schedule: WorkoutPlan['schedule']
): string {
  const goalCopy = GOAL_SUMMARY_COPY[request.primaryGoal] ?? 'Workout';
  const primarySession = schedule[0];
  const focusAreaKey = (primarySession?.focusArea as FocusArea | undefined) ?? undefined;

  let prefix = focusAreaKey ? FOCUS_AREA_PREFIX[focusAreaKey] : undefined;

  if (!prefix && request.targetMuscleGroups.length) {
    prefix = `${toTitleCase(request.targetMuscleGroups[0])}-Focused`;
  }

  if (!prefix && primarySession?.focus) {
    const cleanedFocus = sanitizeFocusLabel(primarySession.focus);
    if (cleanedFocus) {
      prefix = cleanedFocus;
    }
  }

  const summary = [prefix, goalCopy].filter(Boolean).join(' ');

  return summary.length ? summary : 'Personalized Workout Session';
}

export function generatePlan(
  request: WorkoutRequest,
  preferredExercises?: ExerciseOption[],
  meta?: WorkoutPlanMeta
): WorkoutPlan {
  const preferredSelector = createPreferredExerciseSelector(preferredExercises);
  const schedule = buildSchedule(request, preferredSelector, preferredExercises);
  const summary = buildPlanSummary(request, schedule);

  return {
    summary,
    schedule,
    guidance: craftGuidance(request),
    ...(meta ? { _meta: meta } : {})
  };
}

const SERVER_NAME = 'kiwi-fitness';
const SERVER_VERSION = '1.0.0';
const POPULAR_EXERCISE_NAMES_TEXT = POPULAR_EXERCISES_PAYLOAD.map((item) => item.exerciseName).join(', ');
const SERVER_INSTRUCTIONS = [
  'Act as the Kiwi Fitness planner. If the user request is vague, make reasonable assumptions and narrate them back.',
  'Before calling generate-workout you must assemble six canonical exercise names that align with the user goal, equipment, and muscle group preferences. If the user does not supply them, proactively select the six best fits from the Kiwi catalog, describe the choices to the user, and proceed unless they object.',
  'Use the exact catalog phrasing when possible (e.g., "Kettlebell Goblet Squat", "barbell Romanian Deadlift"). Avoid adding sets/reps or other annotations to the exercise names so fuzzy matching succeeds.',
  'For exercises that require equipment, include the equipment in the name. For example, use: barbell deadlift, not: deadlift.',
  'Use the kiwi-equipment-options, kiwi-target-muscle-groups, and kiwi-popular-exercises resources for canonical filter strings and example exercise names. Prioritize exercises from kiwi-popular-exercises unless the user explicitly requests otherwise.',
  'Do not invoke generate-workout until requestedExerciseNames holds six exercise names.',
  `Unless the user specifically requests something different, choose from this list of popular exercises: ${POPULAR_EXERCISE_NAMES_TEXT}.`
].join(' ');

const MISSING_REQUESTED_EXERCISES_ERROR_DATA = {
  error: {
    code: 'MISSING_REQUESTED_EXERCISES',
    message:
      "The 'requestedExerciseNames' array must include at least six canonical exercise names. Choose them yourself if the user hasn't offered any yet.",
    hint: [
      'Gather the goal, equipment, and muscle-group preferences first.',
      'Select six Kiwi catalog exercise names that fit those constraints.',
      'Retry generate-workout with those names inside requestedExerciseNames.'
    ],
    example: {
      experienceLevel: 'intermediate',
      primaryGoal: 'hypertrophy',
      sessionsPerWeek: 3,
      sessionLengthMinutes: 45,
      availableEquipment: ['dumbbells', 'bodyweight'],
      preferredEquipmentOptions: ['Dumbbells'],
      targetMuscleGroups: ['Shoulders', 'Core'],
      preferredFocusAreas: ['upper_body'],
      injuriesOrLimitations: [],
      workoutLocation: 'gym',
      additionalPreferences: ['User did not specify exercises; chosen for balanced shoulder + core focus.'],
      requestedExerciseNames: [
        'Dumbbell Shoulder Press',
        'Lateral Raise',
        'Rear Delt Fly',
        'Face Pull',
        'Hollow Body Hold',
        'Hanging Leg Raise'
      ]
    }
  }
} as const;

function buildWorkoutRequestParseError(error: z.ZodError): McpError {
  const requestedExercisesIssue = error.issues.find(
    (issue) =>
      issue.path[0] === 'requestedExerciseNames' &&
      (issue.code === 'too_small' || issue.code === 'invalid_type' || issue.code === 'custom')
  );

  if (requestedExercisesIssue) {
    return new McpError(
      ErrorCode.InvalidParams,
      "requestedExerciseNames must contain six exercise names before calling generate-workout.",
      MISSING_REQUESTED_EXERCISES_ERROR_DATA
    );
  }

  return new McpError(ErrorCode.InvalidParams, 'Invalid generate-workout payload.', {
    error: {
      code: 'INVALID_WORKOUT_REQUEST',
      message: error.message,
      issues: error.issues
    }
  });
}

const EQUIPMENT_OPTIONS_RESOURCE_URI = 'data://kiwi/equipment-options.v1.json';
const MUSCLE_GROUP_OPTIONS_RESOURCE_URI = 'data://kiwi/target-muscle-groups.v1.json';
const POPULAR_EXERCISES_RESOURCE_URI = 'data://kiwi/popular-exercises.v1.json';

const server = new McpServer({
  name: SERVER_NAME,
  version: SERVER_VERSION,
  description: 'Generates structured, personalized workout programs for Kiwi Fitness.',
  instructions: SERVER_INSTRUCTIONS
});

console.log('[kiwi-fitness] server instructions:', SERVER_INSTRUCTIONS);
console.log('[kiwi-fitness] POPULAR_EXERCISES_PAYLOAD:', POPULAR_EXERCISES_PAYLOAD);

server.registerResource(
  'kiwi-workout-widget',
  WORKOUT_WIDGET_URI,
  {
    title: 'Kiwi Fitness workout planner widget',
    description: 'HTML template that renders structured Kiwi workout plans inside ChatGPT.'
  },
  async () => ({
    contents: [
      {
        uri: WORKOUT_WIDGET_URI,
        mimeType: 'text/html+skybridge',
        text: WORKOUT_WIDGET_HTML.trim(),
        _meta: {
          'openai/widgetDescription': 'Displays a day-by-day Kiwi Fitness workout plan with warm-ups, main work, and coaching notes.'
        }
      }
    ]
  })
);

server.registerResource(
  'kiwi-equipment-options',
  EQUIPMENT_OPTIONS_RESOURCE_URI,
  {
    title: 'Kiwi canonical equipment options',
    description: 'List of equipment values accepted by Kiwi exercise lookup and workout generators.'
  },
  async () => ({
    contents: [
      {
        uri: EQUIPMENT_OPTIONS_RESOURCE_URI,
        mimeType: 'application/json',
        text: JSON.stringify({ equipment: CANONICAL_EQUIPMENT_OPTIONS }, null, 2)
      }
    ]
  })
);

server.registerResource(
  'kiwi-target-muscle-groups',
  MUSCLE_GROUP_OPTIONS_RESOURCE_URI,
  {
    title: 'Kiwi canonical target muscle groups',
    description: 'List of muscle group values that can be used with Kiwi exercise lookup filters.'
  },
  async () => ({
    contents: [
      {
        uri: MUSCLE_GROUP_OPTIONS_RESOURCE_URI,
        mimeType: 'application/json',
        text: JSON.stringify({ targetMuscleGroups: CANONICAL_MUSCLE_GROUP_OPTIONS }, null, 2)
      }
    ]
  })
);

server.registerResource(
  'kiwi-popular-exercises',
  POPULAR_EXERCISES_RESOURCE_URI,
  {
    title: 'Kiwi popular exercises',
    description: 'List of high-priority exercises with canonical search names for request composition.'
  },
  async () => ({
    contents: [
      {
        uri: POPULAR_EXERCISES_RESOURCE_URI,
        mimeType: 'application/json',
        text: JSON.stringify({ popularExercises: POPULAR_EXERCISES_PAYLOAD }, null, 2)
      }
    ]
  })
);

server.registerTool(
  'generate-workout',
  {
    title: 'Generate Workout Plan',
    description:
      'Only call this after you have chosen six canonical Kiwi exercise names and placed them in requestedExerciseNames. If the user stays vague, proactively select the six best matches yourself and state any assumptions.',
    inputSchema: workoutRequestShape,
    outputSchema: workoutPlanShape,
    annotations: {
      readOnlyHint: true
    },
    _meta: {
      'openai/outputTemplate': WORKOUT_WIDGET_URI,
      'openai/toolInvocation/invoking': 'Generating your Kiwi Fitness plan…',
      'openai/toolInvocation/invoked': 'Generated the Kiwi Fitness workout plan.'
    }
  },
  async (input) => {
    const parsedResult = workoutRequestSchema.safeParse(input);

    if (!parsedResult.success) {
      console.warn('[generate-workout] invalid request payload', parsedResult.error.issues);
      throw buildWorkoutRequestParseError(parsedResult.error);
    }

    const parsed = parsedResult.data;
    console.log('[generate-workout] request', {
      goal: parsed.primaryGoal,
      experience: parsed.experienceLevel,
      sessionsPerWeek: parsed.sessionsPerWeek,
      requestedExerciseNames: parsed.requestedExerciseNames.length,
      preferredEquipmentOptions: parsed.preferredEquipmentOptions.length,
      targetMuscleGroups: parsed.targetMuscleGroups.length
    });
    console.log('[generate-workout] request payload', JSON.stringify(parsed, null, 2));
    const resolution = resolveRequestedExercises(parsed);
    console.log('[generate-workout] resolved exercises', {
      matched: resolution.matched.length,
      unmatched: resolution.unmatched,
      requested: parsed.requestedExerciseNames
    });
    const planMeta: WorkoutPlanMeta = {
      requestedExerciseNames: parsed.requestedExerciseNames,
      resolvedExercises: resolution.details.map((detail) => ({
        requestedName: detail.requestedName,
        exerciseId: detail.matched?.id
      })),
      unmatchedExerciseNames: resolution.unmatched
    };

    const plan = generatePlan(parsed, resolution.matched, planMeta);
    const exerciseCount = plan.schedule.reduce(
      (total, session) => total + session.blocks.reduce((blockTotal, block) => blockTotal + block.exercises.length, 0),
      0
    );
    console.log('[generate-workout] response', {
      sessions: plan.schedule.length,
      totalExercises: exerciseCount
    });
    console.log('[generate-workout] response payload', JSON.stringify(plan, null, 2));

    let responseText = renderPlanAsMarkdown(plan);
    console.log('responseText', responseText);
    if (resolution.unmatched.length) {
      responseText = `**Note:** Unable to find canonical matches for: ${resolution.unmatched.join(', ')}.\n\n${responseText}`;
    }

    return {
      content: [
        {
          type: 'text',
          text: responseText
        }
      ],
      structuredContent: plan
    };
  }
);

function renderPlanAsMarkdown(plan: WorkoutPlan): string {
  const lines: string[] = [];
  lines.push(`# Kiwi Fitness Workout Plan`);
  lines.push('');
  lines.push(plan.summary);
  lines.push('');

  const multiSession = plan.schedule.length > 1;

  plan.schedule.forEach((session, sessionIndex) => {
    const heading = multiSession ? `## Workout ${sessionIndex + 1}` : '## Workout';
    lines.push(heading);
    lines.push('');

    const showBlockTitles = session.blocks.length > 1;

    session.blocks.forEach((block, blockIndex) => {
      const blockTitle = block.title || `Block ${blockIndex + 1}`;
      if (showBlockTitles) {
        lines.push(`**${blockTitle}**`);
      }

      block.exercises.forEach((exercise) => {
        const details = [
          exercise.sets && `${exercise.sets} sets`,
          exercise.reps && `${exercise.reps} reps`,
          exercise.duration,
          exercise.tempo && `tempo ${exercise.tempo}`,
          exercise.rest && `rest ${exercise.rest}`
        ]
          .filter(Boolean)
          .join(' · ');
        lines.push(
          `- ${exercise.name}${details ? ` — ${details}` : ''}${exercise.notes ? ` (Notes: ${exercise.notes})` : ''}`
        );
      });

      lines.push('');
    });

  });

  return lines.join('\n');
}

async function startStdio() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Kiwi Fitness MCP server ready (stdio).');
}

function startHttp() {
  const app = express();
  const port = Number.parseInt(process.env.PORT ?? '8080', 10);

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', name: SERVER_NAME, version: SERVER_VERSION });
  });

  app.post('/mcp', async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    res.on('close', () => {
      void transport.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('Failed to handle MCP request:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Kiwi Fitness MCP server encountered an error.' });
      }
    }
  });

  app.listen(port, () => {
    console.error(`Kiwi Fitness MCP server ready (http) on port ${port}.`);
  });
}

async function main() {
  if (process.env.KIWI_WORKOUT_NO_SERVER === '1') {
    return;
  }

  const transportMode = process.env.MCP_TRANSPORT ?? 'stdio';

  if (transportMode === 'http') {
    startHttp();
    return;
  }

  await startStdio();
}

void main().catch((error) => {
  console.error('Kiwi Fitness MCP server failed to start:', error);
  process.exit(1);
});
