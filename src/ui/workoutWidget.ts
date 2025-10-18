export const WORKOUT_WIDGET_URI = 'ui://kiwi/workout-plan-v1.html';

export const WORKOUT_WIDGET_HTML = `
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

  .plan-tagline {
    margin: 0;
    font-size: 1rem;
    font-weight: 500;
    line-height: 1.5;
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
</style>
<script type="module">
  const root = document.getElementById('kiwi-workout-root');

  if (!root) {
    console.warn('Kiwi workout widget failed to initialize: root element missing');
  }

  const combineParts = (parts) =>
    parts
      .map((value) => (typeof value === 'string' ? value.trim() : value))
      .filter((value) => Boolean(value))
      .join(' · ');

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
    if (typeof textContent === 'string') {
      element.textContent = textContent;
    }
    return element;
  };

  const renderEmpty = (message) => {
    clearRoot();
    const empty = create('div', 'empty-state', message);
    root.appendChild(empty);
  };

  const appendList = (container, items, itemClass) => {
    if (!items.length) {
      return;
    }
    const list = create('ul', itemClass);
    items.forEach((entry) => {
      const item = create('li', 'exercise-item');
      item.appendChild(document.createTextNode(entry));
      list.appendChild(item);
    });
    container.appendChild(list);
  };

  const appendExercises = (container, exercises) => {
    if (!exercises.length) {
      return;
    }

    const list = create('ul', 'exercise-list');

    exercises.forEach((exercise) => {
      const item = create('li', 'exercise-item');
      if (exercise.imageUrl) {
        const media = create('div', 'exercise-media');
        const img = document.createElement('img');
        img.src = exercise.imageUrl;
        img.alt = exercise.name ? exercise.name + ' demonstration' : 'Exercise demo';
        img.loading = 'lazy';
        media.appendChild(img);
        item.appendChild(media);
      }

      const content = create('div', 'exercise-content');
      content.appendChild(create('span', 'exercise-name', exercise.name || 'Exercise'));

      const detailParts = [];
      if (exercise.sets) detailParts.push(exercise.sets + ' sets');
      if (exercise.reps) detailParts.push(exercise.reps + ' reps');
      if (exercise.duration) detailParts.push(exercise.duration);
      if (exercise.tempo) detailParts.push('tempo ' + exercise.tempo);
      if (exercise.rest) detailParts.push('rest ' + exercise.rest);

      if (detailParts.length) {
        content.appendChild(create('span', 'exercise-details', detailParts.join(' · ')));
      }

      if (exercise.notes) {
        content.appendChild(create('span', 'exercise-notes', exercise.notes));
      }

      item.appendChild(content);

      list.appendChild(item);
    });

    container.appendChild(list);
  };

  const renderSession = (session) => {
    const card = create('article', 'session-card');

    const heading = create('div', 'session-heading');
    heading.appendChild(create('p', 'session-day', session.day || 'Session'));
    heading.appendChild(create('p', 'session-focus', session.focus || ''));
    card.appendChild(heading);

    const warmups = (session.warmup || []).map((item) => combineParts([
      item.name,
      item.duration
    ]));
    if (warmups.length) {
      card.appendChild(create('h4', 'section-title', 'Warm-up'));
      appendList(card, warmups, 'warmup-list');
    }

    (session.blocks || []).forEach((block) => {
      card.appendChild(create('h4', 'section-title', block.title || 'Training Block'));
      if (block.guidance) {
        card.appendChild(create('p', 'exercise-notes', block.guidance));
      }

      appendExercises(card, block.exercises || []);
    });

    const cooldowns = (session.cooldown || []).map((item) => combineParts([
      item.name,
      item.duration
    ]));
    if (cooldowns.length) {
      card.appendChild(create('h4', 'section-title', 'Cooldown'));
      appendList(card, cooldowns, 'cooldown-list');
    }

    if (session.notes) {
      card.appendChild(create('p', 'notes-text', session.notes));
    }

    return card;
  };

  const renderPlan = (plan) => {
    if (!root) {
      return;
    }

    if (!plan) {
      renderEmpty('Loading workout plan...');
      return;
    }

    clearRoot();

    const summaryText = (plan.summary || 'Kiwi Fitness workout plan').replace(/\s+/g, ' ').trim();
    if (summaryText.length) {
      root.appendChild(create('p', 'plan-tagline', summaryText));
    }

    const sessionsContainer = create('section', 'sessions-grid');
    (plan.schedule || []).forEach((session) => {
      sessionsContainer.appendChild(renderSession(session));
    });
    root.appendChild(sessionsContainer);

    if (Array.isArray(plan.guidance) && plan.guidance.length) {
      const guidanceCard = create('section', 'guidance-card');
      guidanceCard.appendChild(create('h4', 'section-title', 'Coaching Notes'));
      const guidanceList = create('ul', 'guidance-list');
      plan.guidance.forEach((note) => {
        const item = create('li', 'exercise-item', note);
        guidanceList.appendChild(item);
      });
      guidanceCard.appendChild(guidanceList);
      root.appendChild(guidanceCard);
    }
  };

  const extractPlan = (globals) => {
    if (globals && Object.prototype.hasOwnProperty.call(globals, 'toolOutput')) {
      return globals.toolOutput;
    }
    return window.openai && window.openai.toolOutput ? window.openai.toolOutput : null;
  };

  renderPlan(extractPlan(window.openai));

  window.addEventListener('openai:set_globals', (event) => {
    const globals = event && event.detail ? event.detail.globals : undefined;
    if (typeof globals === 'undefined') {
      return;
    }
    renderPlan(extractPlan(globals));
  });
</script>
`;
