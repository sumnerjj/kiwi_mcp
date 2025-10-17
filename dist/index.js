import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import express from 'express';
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
        .describe('Any extra notes (e.g., loves kettlebells, needs quiet workouts).')
};
const workoutRequestSchema = z.object(workoutRequestShape);
const warmupShape = z.object({
    name: z.string(),
    duration: z.string()
});
const exerciseShape = z.object({
    name: z.string(),
    sets: z.string().optional(),
    reps: z.string().optional(),
    duration: z.string().optional(),
    tempo: z.string().optional(),
    rest: z.string().optional(),
    notes: z.string().optional()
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
    guidance: z.array(z.string())
};
const workoutPlanSchema = z.object(workoutPlanShape);
const EQUIPMENT_KEYWORDS = {
    bodyweight: ['bodyweight', 'no equipment', 'none', 'calisthenics'],
    dumbbells: ['dumbbell', 'dumbbells'],
    barbell: ['barbell', 'rack'],
    kettlebells: ['kettlebell', 'kettlebells'],
    machines: ['machine', 'gym', 'cable'],
    bands: ['band', 'resistance band'],
    cardio: ['bike', 'treadmill', 'rower', 'erg', 'elliptical'],
    mobility: ['yoga mat', 'foam roller', 'mobility']
};
const exerciseLibrary = [
    {
        name: 'Compound Lift Complex',
        focus: 'full_body',
        primaryGoal: 'strength',
        equipmentTags: ['barbell', 'dumbbells'],
        prescription: {
            sets: '4',
            reps: '6 reps complex',
            rest: '120s',
            notes: 'Combine clean, front squat, push press.'
        }
    },
    {
        name: 'Total-Body Power Circuit',
        focus: 'full_body',
        primaryGoal: 'weight_loss',
        equipmentTags: ['bodyweight', 'dumbbells', 'kettlebells'],
        prescription: {
            duration: '3 rounds',
            notes: 'Rotate hinge, push, squat, core moves EMOM style.'
        }
    },
    {
        name: 'Athletic Movement Flow',
        focus: 'full_body',
        primaryGoal: 'general_fitness',
        equipmentTags: ['bodyweight'],
        prescription: {
            duration: '4 x 6 min blocks',
            notes: 'Lateral bounds, crawl patterns, rotational core.'
        }
    },
    {
        name: 'Goblet Squat',
        focus: 'lower_body',
        primaryGoal: 'strength',
        equipmentTags: ['dumbbells', 'kettlebells'],
        prescription: { sets: '3', reps: '8-10', tempo: '3-1-1', rest: '90s' }
    },
    {
        name: 'Barbell Back Squat',
        focus: 'lower_body',
        primaryGoal: 'strength',
        equipmentTags: ['barbell'],
        prescription: { sets: '4', reps: '5', rest: '120s' }
    },
    {
        name: 'Walking Lunge',
        focus: 'lower_body',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight', 'dumbbells', 'kettlebells'],
        prescription: { sets: '3', reps: '12 steps each leg', rest: '60s' }
    },
    {
        name: 'Glute Bridge',
        focus: 'lower_body',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3', reps: '15', rest: '45s' }
    },
    {
        name: 'Romanian Deadlift',
        focus: 'lower_body',
        primaryGoal: 'hypertrophy',
        equipmentTags: ['barbell', 'dumbbells', 'kettlebells'],
        prescription: { sets: '4', reps: '10-12', tempo: '3-0-1', rest: '90s' }
    },
    {
        name: 'Kettlebell Swing',
        focus: 'conditioning',
        primaryGoal: 'weight_loss',
        equipmentTags: ['kettlebells'],
        prescription: { sets: '5', reps: '20', rest: '45s' }
    },
    {
        name: 'Push-Up',
        focus: 'upper_body',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3-4', reps: 'AMRAP -2', rest: '60s' }
    },
    {
        name: 'Dumbbell Bench Press',
        focus: 'upper_body',
        primaryGoal: 'hypertrophy',
        equipmentTags: ['dumbbells'],
        prescription: { sets: '4', reps: '8-12', rest: '90s' }
    },
    {
        name: 'Barbell Bench Press',
        focus: 'upper_body',
        primaryGoal: 'strength',
        equipmentTags: ['barbell'],
        prescription: { sets: '5', reps: '5', rest: '120s' }
    },
    {
        name: 'Bent-Over Row',
        focus: 'upper_body',
        primaryGoal: 'any',
        equipmentTags: ['barbell', 'dumbbells'],
        prescription: { sets: '4', reps: '8-10', rest: '90s' }
    },
    {
        name: 'TRX Row',
        focus: 'upper_body',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3', reps: '12-15', rest: '45s' }
    },
    {
        name: 'Band Pull-Apart',
        focus: 'upper_body',
        primaryGoal: 'any',
        equipmentTags: ['bands'],
        prescription: { sets: '3', reps: '20', rest: '30s' }
    },
    {
        name: 'Dead Bug',
        focus: 'core',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3', reps: '10 each side', rest: '30s' }
    },
    {
        name: 'Plank Hold',
        focus: 'core',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3', duration: '45s', rest: '30s' }
    },
    {
        name: 'Hollow Body Hold',
        focus: 'core',
        primaryGoal: 'any',
        equipmentTags: ['bodyweight'],
        prescription: { sets: '3', duration: '30s', rest: '30s' }
    },
    {
        name: 'Interval Sprints',
        focus: 'conditioning',
        primaryGoal: 'endurance',
        equipmentTags: ['cardio'],
        prescription: { sets: '8', duration: '40s on / 20s off', notes: 'Use bike/rower/running.' }
    },
    {
        name: 'Tempo Run',
        focus: 'conditioning',
        primaryGoal: 'endurance',
        equipmentTags: ['cardio'],
        prescription: { duration: '25-35 min', notes: 'Steady state at moderate effort.' }
    },
    {
        name: 'EMOM Circuit',
        focus: 'conditioning',
        primaryGoal: 'weight_loss',
        equipmentTags: ['bodyweight', 'dumbbells'],
        prescription: { duration: '20 min', notes: 'Alternate 3 moves every minute.' }
    },
    {
        name: 'Worlds Greatest Stretch',
        focus: 'mobility',
        primaryGoal: 'any',
        equipmentTags: ['mobility'],
        prescription: { duration: '45s each side' }
    },
    {
        name: 'Cat-Cow Flow',
        focus: 'mobility',
        primaryGoal: 'any',
        equipmentTags: ['mobility'],
        prescription: { duration: '60s' }
    }
];
function normalizeEquipment(input) {
    const normalized = new Set();
    const lowerEquipment = input.availableEquipment.map((item) => item.toLowerCase());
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
    return normalized;
}
function selectExercises(focusArea, primaryGoal, equipment, count) {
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
    const selection = [];
    const available = matches.length > 0 ? matches : fallback;
    for (let i = 0; i < count; i += 1) {
        selection.push(available[i % available.length]);
    }
    return selection;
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
function createSessionBlock(focus, goal, equipment, request) {
    const anchorExercises = selectExercises(focus, goal, equipment, 3);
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
    const exercises = anchorExercises.map((exercise) => ({
        name: exercise.name,
        ...exercise.prescription,
        notes: combineNotes(exercise.prescription.notes, request.injuriesOrLimitations)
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
function optionalFinisher(request, focus, equipment) {
    if (focus === 'mobility') {
        return undefined;
    }
    if (request.sessionLengthMinutes < 40) {
        return undefined;
    }
    const conditioningExercise = selectExercises('conditioning', request.primaryGoal, equipment, 1)[0];
    return {
        title: 'Finisher (Optional)',
        guidance: 'Use this only if you feel fresh. Stop with 2-3 reps in reserve.',
        exercises: [
            {
                name: conditioningExercise.name,
                ...conditioningExercise.prescription,
                notes: combineNotes(conditioningExercise.prescription.notes, request.injuriesOrLimitations)
            }
        ]
    };
}
function buildSchedule(request) {
    const templates = buildSessionTemplates(request);
    const equipment = normalizeEquipment(request);
    return templates.map((template, index) => {
        const warmup = warmupForFocus(template.focusArea, request.experienceLevel);
        const mainBlock = createSessionBlock(template.focusArea, request.primaryGoal, equipment, request);
        const finisher = optionalFinisher(request, template.focusArea, equipment);
        const blocks = finisher ? [mainBlock, finisher] : [mainBlock];
        return {
            day: `Session ${index + 1}`,
            focus: template.focus,
            warmup,
            blocks,
            cooldown: cooldownForFocus(template.focusArea),
            notes: buildSessionNotes(template.focusArea, request)
        };
    });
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
function generatePlan(request) {
    const schedule = buildSchedule(request);
    const summary = `Goal: ${request.primaryGoal.replace('_', ' ')} | Experience: ${request.experienceLevel} | Sessions/week: ${request.sessionsPerWeek}`;
    return {
        summary,
        schedule,
        guidance: craftGuidance(request)
    };
}
const SERVER_NAME = 'kiwi-fitness';
const SERVER_VERSION = '1.0.0';
const WORKOUT_WIDGET_URI = 'ui://kiwi/workout-plan-v1.html';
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
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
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
      item.appendChild(create("span", "exercise-name", exercise.name || "Exercise"));

      const detailParts = [];
      if (exercise.sets) detailParts.push(exercise.sets + " sets");
      if (exercise.reps) detailParts.push(exercise.reps + " reps");
      if (exercise.duration) detailParts.push(exercise.duration);
      if (exercise.tempo) detailParts.push("tempo " + exercise.tempo);
      if (exercise.rest) detailParts.push("rest " + exercise.rest);

      if (detailParts.length) {
        item.appendChild(create("span", "exercise-details", detailParts.join(" · ")));
      }

      if (exercise.notes) {
        item.appendChild(create("span", "exercise-notes", exercise.notes));
      }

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
      renderEmpty("Ask Kiwi Fitness to generate a workout plan to see the details here.");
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
    description: 'Generates structured, personalized workout programs for Kiwi Fitness.'
});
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
server.registerTool('generate-workout', {
    title: 'Generate Workout Plan',
    description: 'Build a multi-session workout plan based on user preferences and context.',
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
    const plan = generatePlan(parsed);
    return {
        content: [
            {
                type: 'text',
                text: renderPlanAsMarkdown(plan)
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
