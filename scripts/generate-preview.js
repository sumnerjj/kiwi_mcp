#!/usr/bin/env node
import { mkdir, writeFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { WORKOUT_WIDGET_HTML } from '../dist/ui/workoutWidget.js';

const SAMPLE_PLAN = {
  summary: 'Upper-Body Muscle Builder',
  schedule: [
    {
      day: 'Session 1',
      focus: 'Upper Body Push',
      focusArea: 'upper_body',
      warmup: [
        { name: 'Light Cardio', duration: '5 min' },
        { name: 'Dynamic Shoulder Prep', duration: '5 min' }
      ],
      blocks: [
        {
          title: 'Strength Block',
          guidance:
            'Increase load when you can complete all sets with strong form and 1-2 reps in reserve.',
          exercises: [
            {
              id: 'dumbbell-bench-press',
              name: 'Bench Press',
              sets: '4',
              reps: '8-10',
              rest: '90s',
              notes: 'Keep ribcage stacked and pause on the chest.',
              imageUrl: 'https://app.exrx.net/upload/images/5b93ebf12ffef.jpg'
            },
            {
              id: 'dumbbell-incline-bench-press',
              name: 'Incline Bench Press',
              sets: '3',
              reps: '10-12',
              rest: '75s',
              notes: 'Set bench to a 30° angle to emphasize upper chest.',
              imageUrl: 'https://app.exrx.net/upload/images/5b93e74f778f3.jpg'
            },
            {
              id: 'dumbbell-shoulder-press',
              name: 'Shoulder Press',
              sets: '3',
              reps: '8-12',
              rest: '75s',
              notes: 'Finish with biceps by ears and avoid arching lower back.',
              imageUrl: 'https://app.exrx.net/upload/images/5b54b5cb5a52a.jpg'
            },
            {
              id: 'dumbbell-lateral-raise',
              name: 'Lateral Raise',
              sets: '3',
              reps: '12-15',
              rest: '60s',
              notes: 'Soft elbows and stop at shoulder height for max tension.',
              imageUrl: 'https://app.exrx.net/upload/images/5b59ef8e97b6f.jpg'
            },
            {
              id: 'cable-tricep-pushdown',
              name: 'Tricep Pushdown',
              sets: '3',
              reps: '12-15',
              rest: '60s',
              notes: 'Keep elbows pinned at sides and squeeze fully at lockout.',
              imageUrl: 'https://app.exrx.net/upload/images/5b750e6c9a99e.jpg'
            },
            {
              id: 'dumbbell-overhead-tricep-extension',
              name: 'Overhead Tricep Extension',
              sets: '2',
              reps: '12-15',
              rest: '60s',
              notes: 'Stretch long head of triceps with elbows toward ceiling.',
              imageUrl: 'https://app.exrx.net/upload/images/5b53edebc1df8.jpg'
            }
          ]
        }
      ],
      cooldown: [
        { name: 'Doorway Chest Stretch', duration: '1 min each side' },
        { name: 'Parasympathetic Breathing', duration: '3 min' }
      ],
      notes: 'Log weights in your training app and aim to progress one lift each session.'
    }
  ],
  guidance: [
    'Aim for 0-1 reps in reserve on the final set of compound lifts.',
    'Prioritize protein (0.8-1g per lb bodyweight) and 7-9 hours of sleep.'
  ]
};

const SAMPLE_PLAN_JSON = JSON.stringify(SAMPLE_PLAN, null, 2);

const previewHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Kiwi Workout Widget Preview</title>
  <style>
    :root {
      color-scheme: light dark;
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      background-color: #f6f8fb;
    }

    body {
      margin: 0;
      padding: 2rem;
      background: linear-gradient(180deg, rgba(14, 122, 254, 0.08), rgba(14, 122, 254, 0));
      display: flex;
      justify-content: center;
    }

    @media (prefers-color-scheme: dark) {
      body {
        background: #0b101a;
      }
    }

    .preview-container {
      max-width: 720px;
      width: 100%;
    }
  </style>
</head>
<body>
  <main class="preview-container">
    <script type="module">
      window.openai = { toolOutput: ${SAMPLE_PLAN_JSON} };
      window.addEventListener('DOMContentLoaded', () => {
        window.dispatchEvent(new CustomEvent('openai:set_globals', { detail: { globals: window.openai } }));
      });
    </script>
    ${WORKOUT_WIDGET_HTML.trim()}
  </main>
</body>
</html>
`;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const outputDir = resolve(__dirname, '../preview');
const outputFile = resolve(outputDir, 'workout-preview.html');

await mkdir(outputDir, { recursive: true });
await writeFile(outputFile, previewHtml, 'utf8');

console.log(`Preview written to ${outputFile}`);
