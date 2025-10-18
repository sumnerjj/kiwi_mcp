import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import express from 'express';
import exerciseList from './exercise_list.json' with { type: 'json' };
import equipmentEnum from './equipment_enum.json' with { type: 'json' };
import targetMuscleGroupsEnum from './target_muscle_group_enum.json' with { type: 'json' };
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
        .array(z
        .string()
        .min(2)
        .max(80)
        .describe('Exercise name you would like included in the session. Provide exact catalog strings when possible.'))
        .min(6, 'Provide at least six exercise names you want included in the workout.')
        .describe('List of exercise names the plan must include. Aim for six canonical names that match the Kiwi exercise library.')
};
const workoutRequestSchema = z.object(workoutRequestShape);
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
        resolvedExercises: z.array(z.object({
            requestedName: z.string(),
            exerciseId: z.string().optional()
        })),
        unmatchedExerciseNames: z.array(z.string())
    })
        .optional()
};
const workoutPlanSchema = z.object(workoutPlanShape);
const EQUIPMENT_KEYWORDS = {
    bodyweight: ['bodyweight', 'body weight', 'no equipment', 'none', 'calisthenics', 'assisted', 'self-assisted'],
    dumbbells: ['dumbbell', 'dumbbells'],
    barbell: ['barbell', 'olympic bar', 'trap bar', 'ez bar'],
    kettlebells: ['kettlebell', 'kb'],
    machines: ['machine', 'gym', 'cable', 'lever', 'smith', 'sled', 'selectorized', 'plate loaded', 'hack squat', 'hammer strength'],
    bands: ['band', 'resistance band', 'mini band', 'loop band'],
    cardio: ['bike', 'treadmill', 'rower', 'erg', 'elliptical', 'ski', 'stepper', 'stair', 'assault', 'airdyne', 'versa', 'jump rope', 'battle rope'],
    mobility: ['yoga mat', 'foam roller', 'mobility', 'stability ball', 'stick', 'roller', 'pilates']
};
function normalizeLookupValue(value) {
    return (value ?? '').toLowerCase().replace(/[^a-z0-9&/,\s-]+/g, '').replace(/\s+/g, ' ').trim();
}
function expandPreferenceKeys(value) {
    const normalized = normalizeLookupValue(value);
    if (!normalized) {
        return [];
    }
    const keys = new Set([normalized]);
    normalized
        .split(/[,&/]+/)
        .map((segment) => normalizeLookupValue(segment))
        .filter((segment) => segment.length > 0)
        .forEach((segment) => keys.add(segment));
    return Array.from(keys);
}
function buildPreferenceSet(values) {
    const set = new Set();
    values.forEach((value) => {
        expandPreferenceKeys(value).forEach((key) => set.add(key));
    });
    return set;
}
export const CANONICAL_EQUIPMENT_OPTIONS = Array.from(new Set(equipmentEnum
    .map((record) => record.equipment?.trim())
    .filter((value) => Boolean(value && value.length)))).sort((a, b) => a.localeCompare(b));
export const CANONICAL_MUSCLE_GROUP_OPTIONS = Array.from(new Set(targetMuscleGroupsEnum
    .map((record) => record.target_muscle_group?.trim())
    .filter((value) => Boolean(value && value.length)))).sort((a, b) => a.localeCompare(b));
export function mapEquipmentStringsToTags(values) {
    const normalizedTokens = buildPreferenceSet(values);
    const tags = new Set();
    normalizedTokens.forEach((token) => {
        Object.entries(EQUIPMENT_KEYWORDS).forEach(([tag, keywords]) => {
            if (keywords.some((keyword) => token.includes(keyword))) {
                tags.add(tag);
            }
        });
    });
    return tags;
}
const rawExerciseRecords = exerciseList.filter((record) => typeof record.exercise_display_name === 'string' && record.exercise_display_name.trim().length > 0);
const EXERCISE_ID_SANITIZE_PATTERN = /[^a-z0-9]+/g;
const SLUG_COLLAPSE_PATTERN = /-{2,}/g;
function slugifyExerciseName(name) {
    const sanitized = name
        .toLowerCase()
        .replace(EXERCISE_ID_SANITIZE_PATTERN, '-')
        .replace(SLUG_COLLAPSE_PATTERN, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
    return sanitized || 'exercise';
}
const generatedSlugCounts = new Map();
function uniqueExerciseId(name) {
    const base = slugifyExerciseName(name);
    const count = generatedSlugCounts.get(base) ?? 0;
    generatedSlugCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
}
const FOCUS_RULES = [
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
function deriveFocusArea(record) {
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
const EQUIPMENT_RULES = [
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
function deriveEquipmentTags(record, focus) {
    const sourceValue = record.equipment?.toLowerCase() ?? '';
    const tags = new Set();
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
        }
        else if (focus === 'mobility') {
            tags.add('mobility');
        }
    }
    if (!tags.size) {
        tags.add('bodyweight');
    }
    return Array.from(tags);
}
function derivePrimaryGoal(focus) {
    if (focus === 'conditioning') {
        return 'endurance';
    }
    if (focus === 'mobility') {
        return 'general_fitness';
    }
    return 'any';
}
const DEFAULT_PRESCRIPTIONS = {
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
const POPULAR_EXERCISE_IDS = new Set([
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
function buildPrescription(focus, targetGroup) {
    const base = { ...DEFAULT_PRESCRIPTIONS[focus] };
    if (targetGroup && targetGroup.trim().length > 0) {
        base.notes = base.notes
            ? `${base.notes} Target: ${targetGroup}.`
            : `Target: ${targetGroup}.`;
    }
    return base;
}
export const exerciseLibrary = rawExerciseRecords.map((record) => {
    const displayName = record.exercise_display_name.trim();
    const searchName = (record.exercise_search_name ?? record.exercise_display_name).trim();
    const focus = deriveFocusArea(record);
    const targetGroup = record.target_muscle_group?.trim() || undefined;
    const equipmentTags = deriveEquipmentTags(record, focus);
    const primaryGoal = derivePrimaryGoal(focus);
    const id = uniqueExerciseId(searchName);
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
        popular: POPULAR_EXERCISE_IDS.has(id),
        prescription: buildPrescription(focus, targetGroup)
    };
});
const EXERCISES_BY_ID = new Map(exerciseLibrary.map((exercise) => [exercise.id, exercise]));
const POPULAR_EXERCISES_PAYLOAD = exerciseLibrary
    .filter((exercise) => POPULAR_EXERCISE_IDS.has(exercise.id))
    .map((exercise) => ({
    id: exercise.id,
    displayName: exercise.name,
    searchName: exercise.searchName
}))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
export function normalizeEquipment(input) {
    const normalized = new Set();
    const combinedEquipmentInputs = [...input.availableEquipment, ...(input.preferredEquipmentOptions ?? [])];
    const lowerEquipment = combinedEquipmentInputs.map((item) => item.toLowerCase());
    for (const [tag, keywords] of Object.entries(EQUIPMENT_KEYWORDS)) {
        if (lowerEquipment.some((item) => keywords.some((keyword) => item.includes(keyword)))) {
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
export function buildPlanPreferences(request) {
    return {
        equipment: buildPreferenceSet(request.preferredEquipmentOptions ?? []),
        muscleGroups: buildPreferenceSet(request.targetMuscleGroups ?? [])
    };
}
function preferenceScore(exercise, planPreferences) {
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
export function selectExercises(focusArea, primaryGoal, equipment, count, preferredSelector, planPreferences) {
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
    const equipmentFallback = exerciseLibrary.filter((exercise) => exercise.equipmentTags.some((tag) => equipment.has(tag)));
    const preferred = preferredSelector ? preferredSelector(focusArea, count) : [];
    const selection = preferred.slice(0, count);
    if (selection.length >= count) {
        return selection;
    }
    let availableBase;
    if (matches.length > 0) {
        availableBase = matches;
    }
    else if (equipmentFallback.length > 0) {
        availableBase = equipmentFallback;
    }
    else if (fallback.length > 0) {
        availableBase = fallback;
    }
    else {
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
function uniqueExercises(exercises) {
    const seen = new Set();
    const unique = [];
    exercises.forEach((exercise) => {
        if (!seen.has(exercise.id)) {
            seen.add(exercise.id);
            unique.push(exercise);
        }
    });
    return unique;
}
export function ensureExercisesHaveImages(exercises, focus, count, equipment) {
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
    const extras = candidates.slice(0, needed);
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
const GLOBAL_BUCKET_KEY = '__global__';
function createPreferredExerciseSelector(selectedExercises) {
    if (!selectedExercises || selectedExercises.length === 0) {
        return undefined;
    }
    const baseBuckets = [
        ['full_body', []],
        ['upper_body', []],
        ['lower_body', []],
        ['core', []],
        ['conditioning', []],
        ['mobility', []],
        [GLOBAL_BUCKET_KEY, []]
    ];
    const buckets = new Map(baseBuckets);
    const used = new Set();
    const pushToBucket = (key, exercise) => {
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
    const takeFromBucket = (key, targetCount, picks) => {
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
    return (focusArea, targetCount) => {
        const picks = [];
        takeFromBucket(focusArea, targetCount, picks);
        if (picks.length < targetCount) {
            takeFromBucket(GLOBAL_BUCKET_KEY, targetCount, picks);
        }
        return picks.slice(0, targetCount);
    };
}
export function scoreExercisesForCandidate(options) {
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
            }
            else if (searchName.includes(normalizedQuery)) {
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
                }
                else if (displayName.includes(coreQuery)) {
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
            }
            else if (exercise.primaryGoal === 'any') {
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
export function resolveRequestedExercises(request) {
    const equipmentFilter = normalizeEquipment(request);
    const planPreferences = buildPlanPreferences(request);
    const focusFilter = request.preferredFocusAreas.length
        ? new Set(request.preferredFocusAreas)
        : undefined;
    const usedIdentifiers = new Set();
    const matched = [];
    const unmatched = [];
    const details = [];
    request.requestedExerciseNames.forEach((requestedName) => {
        const attemptConfigs = [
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
        let matches = [];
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
        let chosen;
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
        }
        else {
            unmatched.push(requestedName);
            details.push({ requestedName });
        }
    });
    return { matched, unmatched, details };
}
function buildSessionTemplates(request) {
    const baseFocusAreas = request.preferredFocusAreas.length
        ? request.preferredFocusAreas
        : deriveDefaultFocusAreas(request.sessionsPerWeek, request.primaryGoal);
    const scheduled = Array.from({ length: request.sessionsPerWeek }, (_, index) => baseFocusAreas[index % baseFocusAreas.length]);
    return scheduled.map((focusArea, index) => ({
        focus: describeFocusArea(focusArea, index),
        focusArea
    }));
}
function deriveDefaultFocusAreas(sessionsPerWeek, primaryGoal) {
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
        const template = ['upper_body', 'lower_body', 'conditioning', 'full_body'];
        return template;
    }
    const extendedTemplate = [
        'upper_body',
        'lower_body',
        'conditioning',
        'core',
        'full_body',
        'mobility'
    ];
    return extendedTemplate.slice(0, sessionsPerWeek);
}
function describeFocusArea(focus, index) {
    const mapping = {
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
function warmupForFocus(focusArea, experience) {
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
function cooldownForFocus(focusArea) {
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
function createSessionBlock(focus, goal, equipment, request, preferredSelector, planPreferences, forcedExercises) {
    const forced = forcedExercises ? uniqueExercises(forcedExercises) : [];
    const baseCount = Math.max(6, forced.length);
    const forcedIds = new Set(forced.map((exercise) => exercise.id));
    let anchorExercises;
    if (forced.length > 0) {
        anchorExercises = [...forced];
        if (anchorExercises.length < baseCount) {
            const needed = baseCount - anchorExercises.length;
            const fillers = selectExercises(focus, goal, equipment, needed, preferredSelector, planPreferences).filter((exercise) => !forcedIds.has(exercise.id));
            anchorExercises = [...anchorExercises, ...fillers];
        }
    }
    else {
        anchorExercises = selectExercises(focus, goal, equipment, baseCount, preferredSelector, planPreferences);
    }
    const exercisesWithImages = ensureExercisesHaveImages(anchorExercises, focus, baseCount, equipment);
    const blockTitle = goal === 'strength'
        ? 'Main Strength Work'
        : goal === 'hypertrophy'
            ? 'Hypertrophy Volume Block'
            : goal === 'endurance'
                ? 'Endurance Intervals'
                : goal === 'weight_loss'
                    ? 'Metabolic Conditioning Block'
                    : 'Primary Training Block';
    const blockGuidance = focus === 'conditioning'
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
function combineNotes(baseNotes, limitations) {
    if (!limitations.length) {
        return baseNotes;
    }
    const cautionNote = `Modify as needed around: ${limitations.join(', ')}.`;
    if (baseNotes && baseNotes.length) {
        return `${baseNotes} ${cautionNote}`.trim();
    }
    return cautionNote;
}
function optionalFinisher(request, focus, equipment, preferredSelector, planPreferences) {
    return undefined;
}
function buildSchedule(request, preferredSelector, forcedExercises) {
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
            focusArea: 'full_body'
        }
        : template;
    const warmup = warmupForFocus(sessionTemplate.focusArea, request.experienceLevel);
    const mainBlock = createSessionBlock(sessionTemplate.focusArea, request.primaryGoal, equipment, request, preferredSelector, planPreferences, forced);
    const finisher = optionalFinisher(request, sessionTemplate.focusArea, equipment, preferredSelector, planPreferences);
    const blocks = finisher ? [mainBlock, finisher] : [mainBlock];
    return [
        {
            day: 'Session 1',
            focus: sessionTemplate.focus,
            warmup,
            blocks,
            cooldown: cooldownForFocus(sessionTemplate.focusArea),
            notes: buildSessionNotes(sessionTemplate.focusArea, request)
        }
    ];
}
function buildSessionNotes(focus, request) {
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
function craftGuidance(request) {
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
export function generatePlan(request, preferredExercises, meta) {
    const preferredSelector = createPreferredExerciseSelector(preferredExercises);
    const schedule = buildSchedule(request, preferredSelector, preferredExercises);
    const summary = `Goal: ${request.primaryGoal.replace('_', ' ')} | Experience: ${request.experienceLevel} | Sessions/week: ${request.sessionsPerWeek}`;
    return {
        summary,
        schedule,
        guidance: craftGuidance(request),
        ...(meta ? { _meta: meta } : {})
    };
}
const SERVER_NAME = 'kiwi-fitness';
const SERVER_VERSION = '1.0.0';
const SERVER_INSTRUCTIONS = [
    'Before calling generate-workout, decide on six exercise names from the Kiwi catalog that align with the user goal and equipment. '
        + 'Include those six names in the requestedExerciseNames array so the plan can resolve them to canonical movements.',
    'Use the exact catalog phrasing when possible (e.g., "Goblet Squat", "Romanian Deadlift"). Avoid adding sets/reps or other annotations to the exercise names so fuzzy matching succeeds.',
    'Use the kiwi-equipment-options, kiwi-target-muscle-groups, and kiwi-popular-exercises resources for canonical filter strings and example exercise names. Prioritize exercises from kiwi-popular-exercises unless the user explicitly requests otherwise.',
    'Only call generate-workout after you have the final exercise list and user preferences gathered.'
].join(' ');
const WORKOUT_WIDGET_URI = 'ui://kiwi/workout-plan-v1.html';
const EQUIPMENT_OPTIONS_RESOURCE_URI = 'data://kiwi/equipment-options.v1.json';
const MUSCLE_GROUP_OPTIONS_RESOURCE_URI = 'data://kiwi/target-muscle-groups.v1.json';
const POPULAR_EXERCISES_RESOURCE_URI = 'data://kiwi/popular-exercises.v1.json';
const WORKOUT_WIDGET_HTML = `
<div id="kiwi-workout-root" class="app-shell">
  <div class="empty-state">Waiting for a workout plan…</div>
</div>
<style>
  :root {
    color-scheme: light dark;
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background-color: transparent;
  }

  body {
    margin: 0;
    padding: 0;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding: 1.25rem;
    background: rgba(255, 255, 255, 0.7);
    backdrop-filter: blur(12px);
    border-radius: 16px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    color: #1a1a1a;
  }

  @media (prefers-color-scheme: dark) {
    .app-shell {
      background: rgba(18, 18, 18, 0.9);
      border-color: rgba(255, 255, 255, 0.12);
      color: #f2f2f2;
    }
  }

  .plan-header {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .plan-title {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 600;
  }

  .plan-summary {
    margin: 0;
    line-height: 1.5;
    font-size: 1rem;
    color: inherit;
  }

  .sessions-grid {
    display: grid;
    gap: 1rem;
  }

  .session-card {
    border-radius: 12px;
    border: 1px solid rgba(0, 0, 0, 0.06);
    padding: 1rem;
    background: rgba(255, 255, 255, 0.65);
  }

  @media (prefers-color-scheme: dark) {
    .session-card {
      border-color: rgba(255, 255, 255, 0.12);
      background: rgba(25, 25, 25, 0.85);
    }
  }

  .session-heading {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
  }

  .session-day {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
  }

  .session-focus {
    margin: 0;
    font-size: 0.95rem;
    color: inherit;
    opacity: 0.8;
  }

  .section-title {
    margin: 1rem 0 0.5rem;
    font-size: 0.9rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .exercise-item {
    display: grid;
    grid-template-columns: minmax(96px, 110px) 1fr;
    gap: 0.75rem;
    align-items: start;
  }

  .exercise-name {
    font-weight: 600;
  }

  .exercise-details {
    font-size: 0.9rem;
    opacity: 0.8;
  }

  .exercise-notes {
    font-size: 0.85rem;
    opacity: 0.75;
  }

  .exercise-media img {
    width: 100%;
    max-width: 110px;
    border-radius: 10px;
    object-fit: cover;
    aspect-ratio: 1 / 1;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
  }

  .exercise-content {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .guidance-card {
    border-radius: 12px;
    border: 1px solid rgba(0, 0, 0, 0.06);
    padding: 1rem;
    background: rgba(240, 248, 255, 0.65);
  }

  @media (prefers-color-scheme: dark) {
    .guidance-card {
      border-color: rgba(255, 255, 255, 0.12);
      background: rgba(39, 58, 75, 0.6);
    }
  }

  .empty-state {
    font-size: 0.95rem;
    text-align: center;
    padding: 1rem;
    border: 1px dashed rgba(0, 0, 0, 0.2);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.5);
  }

  @media (prefers-color-scheme: dark) {
    .empty-state {
      border-color: rgba(255, 255, 255, 0.2);
      background: rgba(25, 25, 25, 0.6);
    }
  }

  .notes-text {
    font-size: 0.9rem;
    opacity: 0.8;
    margin-top: 0.5rem;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    background: rgba(14, 122, 254, 0.12);
    color: #0e7afe;
  }

  @media (prefers-color-scheme: dark) {
    .badge {
      background: rgba(56, 161, 255, 0.16);
      color: #8ecbff;
    }
  }
</style>
<script type="module">
  const root = document.getElementById("kiwi-workout-root");

  if (!root) {
    console.warn("Kiwi workout widget failed to initialize: root element missing");
  }

  const combineParts = (parts) =>
    parts
      .map((value) => (typeof value === "string" ? value.trim() : value))
      .filter((value) => Boolean(value))
      .join(" · ");

  const clearRoot = () => {
    while (root.firstChild) {
      root.removeChild(root.firstChild);
    }
  };

  const create = (tag, className, textContent) => {
    const element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (typeof textContent === "string") {
      element.textContent = textContent;
    }
    return element;
  };

  const renderEmpty = (message) => {
    clearRoot();
    const empty = create("div", "empty-state", message);
    root.appendChild(empty);
  };

  const appendList = (container, items, itemClass) => {
    if (!items.length) {
      return;
    }
    const list = create("ul", itemClass);
    items.forEach((entry) => {
      const item = create("li", "exercise-item");
      item.appendChild(document.createTextNode(entry));
      list.appendChild(item);
    });
    container.appendChild(list);
  };

  const appendExercises = (container, exercises) => {
    if (!exercises.length) {
      return;
    }

    const list = create("ul", "exercise-list");

    exercises.forEach((exercise) => {
      const item = create("li", "exercise-item");
      if (exercise.imageUrl) {
        const media = create("div", "exercise-media");
        const img = document.createElement("img");
        img.src = exercise.imageUrl;
        img.alt = exercise.name ? exercise.name + ' demonstration' : 'Exercise demo';
        img.loading = 'lazy';
        media.appendChild(img);
        item.appendChild(media);
      }

      const content = create("div", "exercise-content");
      content.appendChild(create("span", "exercise-name", exercise.name || "Exercise"));

      const detailParts = [];
      if (exercise.sets) detailParts.push(exercise.sets + " sets");
      if (exercise.reps) detailParts.push(exercise.reps + " reps");
      if (exercise.duration) detailParts.push(exercise.duration);
      if (exercise.tempo) detailParts.push("tempo " + exercise.tempo);
      if (exercise.rest) detailParts.push("rest " + exercise.rest);

      if (detailParts.length) {
        content.appendChild(create("span", "exercise-details", detailParts.join(" · ")));
      }

      if (exercise.notes) {
        content.appendChild(create("span", "exercise-notes", exercise.notes));
      }

      item.appendChild(content);

      list.appendChild(item);
    });

    container.appendChild(list);
  };

  const renderSession = (session) => {
    const card = create("article", "session-card");

    const heading = create("div", "session-heading");
    heading.appendChild(create("p", "session-day", session.day || "Session"));
    heading.appendChild(create("p", "session-focus", session.focus || ""));
    card.appendChild(heading);

    const warmups = (session.warmup || []).map((item) => combineParts([
      item.name,
      item.duration
    ]));
    if (warmups.length) {
      card.appendChild(create("h4", "section-title", "Warm-up"));
      appendList(card, warmups, "warmup-list");
    }

    (session.blocks || []).forEach((block) => {
      card.appendChild(create("h4", "section-title", block.title || "Training Block"));
      if (block.guidance) {
        card.appendChild(create("p", "exercise-notes", block.guidance));
      }

      appendExercises(card, block.exercises || []);
    });

    const cooldowns = (session.cooldown || []).map((item) => combineParts([
      item.name,
      item.duration
    ]));
    if (cooldowns.length) {
      card.appendChild(create("h4", "section-title", "Cooldown"));
      appendList(card, cooldowns, "cooldown-list");
    }

    if (session.notes) {
      card.appendChild(create("p", "notes-text", session.notes));
    }

    return card;
  };

  const renderPlan = (plan) => {
    if (!root) {
      return;
    }

    if (!plan) {
      renderEmpty("Loading workout plan...");
      return;
    }

    clearRoot();

    const header = create("section", "plan-header");
    header.appendChild(create("span", "badge", "Workout Plan"));
    header.appendChild(create("h1", "plan-title", "Kiwi Fitness Weekly Plan"));
    if (plan.summary) {
      header.appendChild(create("p", "plan-summary", plan.summary));
    }
    root.appendChild(header);

    const sessionsContainer = create("section", "sessions-grid");
    (plan.schedule || []).forEach((session) => {
      sessionsContainer.appendChild(renderSession(session));
    });
    root.appendChild(sessionsContainer);

    if (Array.isArray(plan.guidance) && plan.guidance.length) {
      const guidanceCard = create("section", "guidance-card");
      guidanceCard.appendChild(create("h4", "section-title", "Coaching Notes"));
      const guidanceList = create("ul", "guidance-list");
      plan.guidance.forEach((note) => {
        const item = create("li", "exercise-item", note);
        guidanceList.appendChild(item);
      });
      guidanceCard.appendChild(guidanceList);
      root.appendChild(guidanceCard);
    }
  };

  const extractPlan = (globals) => {
    if (globals && Object.prototype.hasOwnProperty.call(globals, "toolOutput")) {
      return globals.toolOutput;
    }
    return window.openai && window.openai.toolOutput ? window.openai.toolOutput : null;
  };

  renderPlan(extractPlan(window.openai));

  window.addEventListener("openai:set_globals", (event) => {
    const globals = event && event.detail ? event.detail.globals : undefined;
    if (typeof globals === "undefined") {
      return;
    }
    renderPlan(extractPlan(globals));
  });
</script>
`;
const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    description: 'Generates structured, personalized workout programs for Kiwi Fitness.',
    instructions: SERVER_INSTRUCTIONS
});
console.log('[kiwi-fitness] server instructions:', SERVER_INSTRUCTIONS);
server.registerResource('kiwi-workout-widget', WORKOUT_WIDGET_URI, {
    title: 'Kiwi Fitness workout planner widget',
    description: 'HTML template that renders structured Kiwi workout plans inside ChatGPT.'
}, async () => ({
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
}));
server.registerResource('kiwi-equipment-options', EQUIPMENT_OPTIONS_RESOURCE_URI, {
    title: 'Kiwi canonical equipment options',
    description: 'List of equipment values accepted by Kiwi exercise lookup and workout generators.'
}, async () => ({
    contents: [
        {
            uri: EQUIPMENT_OPTIONS_RESOURCE_URI,
            mimeType: 'application/json',
            text: JSON.stringify({ equipment: CANONICAL_EQUIPMENT_OPTIONS }, null, 2)
        }
    ]
}));
server.registerResource('kiwi-target-muscle-groups', MUSCLE_GROUP_OPTIONS_RESOURCE_URI, {
    title: 'Kiwi canonical target muscle groups',
    description: 'List of muscle group values that can be used with Kiwi exercise lookup filters.'
}, async () => ({
    contents: [
        {
            uri: MUSCLE_GROUP_OPTIONS_RESOURCE_URI,
            mimeType: 'application/json',
            text: JSON.stringify({ targetMuscleGroups: CANONICAL_MUSCLE_GROUP_OPTIONS }, null, 2)
        }
    ]
}));
server.registerResource('kiwi-popular-exercises', POPULAR_EXERCISES_RESOURCE_URI, {
    title: 'Kiwi popular exercises',
    description: 'List of high-priority exercises with canonical search names for request composition.'
}, async () => ({
    contents: [
        {
            uri: POPULAR_EXERCISES_RESOURCE_URI,
            mimeType: 'application/json',
            text: JSON.stringify({ popularExercises: POPULAR_EXERCISES_PAYLOAD }, null, 2)
        }
    ]
}));
server.registerTool('generate-workout', {
    title: 'Generate Workout Plan',
    description: 'Use this when you need a single-session workout plan built around six specific exercise names provided in requestedExerciseNames, honoring the user’s equipment and muscle group preferences.',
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
}, async (input) => {
    const parsed = workoutRequestSchema.parse(input);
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
    const planMeta = {
        requestedExerciseNames: parsed.requestedExerciseNames,
        resolvedExercises: resolution.details.map((detail) => ({
            requestedName: detail.requestedName,
            exerciseId: detail.matched?.id
        })),
        unmatchedExerciseNames: resolution.unmatched
    };
    const plan = generatePlan(parsed, resolution.matched, planMeta);
    const exerciseCount = plan.schedule.reduce((total, session) => total + session.blocks.reduce((blockTotal, block) => blockTotal + block.exercises.length, 0), 0);
    console.log('[generate-workout] response', {
        sessions: plan.schedule.length,
        totalExercises: exerciseCount
    });
    console.log('[generate-workout] response payload', JSON.stringify(plan, null, 2));
    let responseText = renderPlanAsMarkdown(plan);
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
});
function renderPlanAsMarkdown(plan) {
    const lines = [];
    lines.push(`# Kiwi Fitness Workout Plan`);
    lines.push('');
    lines.push(plan.summary);
    lines.push('');
    plan.schedule.forEach((session) => {
        lines.push(`## ${session.day}: ${session.focus}`);
        if (session.warmup?.length) {
            lines.push('**Warm-up**');
            session.warmup.forEach((item) => {
                lines.push(`- ${item.name} — ${item.duration}`);
            });
            lines.push('');
        }
        session.blocks.forEach((block) => {
            lines.push(`**${block.title}**${block.guidance ? ` _(${block.guidance})_` : ''}`);
            block.exercises.forEach((exercise) => {
                const details = [exercise.sets && `${exercise.sets} sets`, exercise.reps && `${exercise.reps} reps`, exercise.duration, exercise.tempo && `tempo ${exercise.tempo}`, exercise.rest && `rest ${exercise.rest}`]
                    .filter(Boolean)
                    .join(' · ');
                lines.push(`- ${exercise.name}${details ? ` — ${details}` : ''}${exercise.notes ? ` (Notes: ${exercise.notes})` : ''}`);
            });
            lines.push('');
        });
        if (session.cooldown?.length) {
            lines.push('**Cooldown**');
            session.cooldown.forEach((item) => {
                lines.push(`- ${item.name} — ${item.duration}`);
            });
            lines.push('');
        }
        if (session.notes) {
            lines.push(`_Notes:_ ${session.notes}`);
            lines.push('');
        }
    });
    if (plan.guidance.length) {
        lines.push('## Coaching Notes');
        plan.guidance.forEach((guideline) => {
            lines.push(`- ${guideline}`);
        });
    }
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
        }
        catch (error) {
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
