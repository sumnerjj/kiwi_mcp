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
const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    description: 'Generates structured, personalized workout programs for Kiwi Fitness.'
});
server.registerTool('generate-workout', {
    title: 'Generate Workout Plan',
    description: 'Build a multi-session workout plan based on user preferences and context.',
    inputSchema: workoutRequestShape,
    outputSchema: workoutPlanShape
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
