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
    gap: 0rem;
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
    padding: 1rem 0;
  }

  .session-section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .session-section + .session-section {
    margin-top: 1.25rem;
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
    gap: 0;
  }

  .exercise-item {
    display: grid;
    grid-template-columns: minmax(96px, 110px) 1fr;
    gap: 0.75rem;
    align-items: start;
    padding: 0.75rem 0;
    cursor: pointer;
  }

  .exercise-item:hover {
    background: rgba(0, 0, 0, 0.03);
  }

  .exercise-item:focus-visible {
    outline: 2px solid rgba(17, 126, 255, 0.7);
    outline-offset: 4px;
    border-radius: 10px;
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

  .exercise-detail {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-items: center;
    text-align: center;
  }

  .detail-title {
    margin: 0;
    font-size: 1.4rem;
    font-weight: 600;
    text-align: center;
  }

  .detail-media {
    width: 100%;
    display: flex;
    justify-content: center;
  }

  .detail-video {
    width: 100%;
    max-width: 520px;
    border-radius: 14px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
    background: #000;
  }

  .detail-fallback {
    font-size: 0.9rem;
    opacity: 0.8;
  }

  .detail-controls {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
    justify-content: center;
  }

  .detail-button {
    border: none;
    background: #0b5eff;
    color: #fff;
    font-weight: 600;
    padding: 0.65rem 1.4rem;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.2s ease;
  }

  .detail-button.secondary {
    background: rgba(0, 0, 0, 0.08);
    color: inherit;
  }

  .detail-button:disabled {
    background: rgba(0, 0, 0, 0.15);
    color: rgba(0, 0, 0, 0.45);
    cursor: not-allowed;
  }

  .detail-button:not(:disabled):hover {
    background: #004be1;
  }

  .detail-meta {
    font-size: 0.95rem;
    opacity: 0.85;
  }

  .exercise-content {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .exercise-item + .exercise-item {
    border-top: 1px solid rgba(0, 0, 0, 0.08);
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
    .exercise-item + .exercise-item {
      border-top-color: rgba(255, 255, 255, 0.12);
    }

    .exercise-item:hover {
      background: rgba(255, 255, 255, 0.05);
    }

    .empty-state {
      border-color: rgba(255, 255, 255, 0.2);
      background: rgba(25, 25, 25, 0.6);
    }

    .detail-button.secondary {
      background: rgba(255, 255, 255, 0.12);
      color: inherit;
    }

    .detail-button:disabled {
      background: rgba(255, 255, 255, 0.12);
      color: rgba(255, 255, 255, 0.4);
    }
  }

</style>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js"></script>
<script type="module">
  const root = document.getElementById('kiwi-workout-root');

  if (!root) {
    console.warn('Kiwi workout widget failed to initialize: root element missing');
  }

  const state = {
    plan: null,
    selected: null,
    hlsInstance: null
  };

  const teardownHls = () => {
    const instance = state.hlsInstance;
    if (instance && typeof instance.destroy === 'function') {
      try {
        instance.destroy();
      } catch (error) {
        console.warn('Failed to destroy HLS instance', error);
      }
    }
    state.hlsInstance = null;
  };

  const clearRoot = () => {
    while (root && root.firstChild) {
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

  const createButton = (label, className) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'detail-button' + (className ? ' ' + className : '');
    button.textContent = label;
    return button;
  };

  const renderEmpty = (message) => {
    if (!root) {
      return;
    }
    teardownHls();
    clearRoot();
    const empty = create('div', 'empty-state', message);
    root.appendChild(empty);
  };

  const selectExercise = (selection) => {
    state.selected = selection;
    teardownHls();
    render();
  };

  const appendExercises = (container, exercises, sessionIndex, blockIndex) => {
    if (!exercises.length) {
      return;
    }

    const list = create('ul', 'exercise-list');

    exercises.forEach((exercise, exerciseIndex) => {
      const item = create('li', 'exercise-item');
      item.tabIndex = 0;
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

      const selection = {
        sessionIndex,
        blockIndex,
        exerciseIndex
      };

      const handleSelect = (event) => {
        event.preventDefault();
        selectExercise(selection);
      };

      item.addEventListener('click', handleSelect);
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          handleSelect(event);
        }
      });

      list.appendChild(item);
    });

    container.appendChild(list);
  };

  const renderSession = (session, sessionIndex) => {
    const card = create('article', 'session-card');

    const blocks = Array.isArray(session.blocks) ? session.blocks : [];
    const showBlockTitles = blocks.length > 1;

    blocks.forEach((block, blockIndex) => {
      if (showBlockTitles) {
        const blockTitle = block && block.title ? block.title : 'Block ' + (blockIndex + 1);
        card.appendChild(create('h4', 'section-title', blockTitle));
      }

      appendExercises(
        card,
        block && Array.isArray(block.exercises) ? block.exercises : [],
        sessionIndex,
        blockIndex
      );
    });

    return card;
  };

  const renderPlanList = () => {
    if (!root) {
      return;
    }

    const plan = state.plan;
    if (!plan) {
      renderEmpty('Loading workout plan...');
      return;
    }

    teardownHls();
    clearRoot();

    const summaryText = plan.summary || 'Kiwi Fitness workout plan';
    if (summaryText.length) {
      root.appendChild(create('p', 'plan-tagline', summaryText));
    }

    const sessionsContainer = create('section', 'sessions-grid');
    (plan.schedule || []).forEach((session, sessionIndex) => {
      sessionsContainer.appendChild(renderSession(session, sessionIndex));
    });
    root.appendChild(sessionsContainer);
  };

  const findNextSelection = (selection) => {
    const plan = state.plan;
    if (!plan) {
      return null;
    }

    const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
    const { sessionIndex, blockIndex, exerciseIndex } = selection;
    const session = schedule[sessionIndex];
    if (!session) {
      return null;
    }

    const blocks = Array.isArray(session.blocks) ? session.blocks : [];
    const block = blocks[blockIndex];
    const exercises = block && Array.isArray(block.exercises) ? block.exercises : [];

    if (exerciseIndex + 1 < exercises.length) {
      return {
        sessionIndex,
        blockIndex,
        exerciseIndex: exerciseIndex + 1
      };
    }

    for (let nextBlock = blockIndex + 1; nextBlock < blocks.length; nextBlock += 1) {
      const candidate = blocks[nextBlock];
      const candidateExercises = candidate && Array.isArray(candidate.exercises) ? candidate.exercises : [];
      if (candidateExercises.length) {
        return {
          sessionIndex,
          blockIndex: nextBlock,
          exerciseIndex: 0
        };
      }
    }

    for (let nextSession = sessionIndex + 1; nextSession < schedule.length; nextSession += 1) {
      const candidateSession = schedule[nextSession];
      if (!candidateSession) {
        continue;
      }
      const candidateBlocks = Array.isArray(candidateSession.blocks) ? candidateSession.blocks : [];
      for (let candidateBlockIndex = 0; candidateBlockIndex < candidateBlocks.length; candidateBlockIndex += 1) {
        const candidateBlock = candidateBlocks[candidateBlockIndex];
        const candidateExercises =
          candidateBlock && Array.isArray(candidateBlock.exercises) ? candidateBlock.exercises : [];
        if (candidateExercises.length) {
          return {
            sessionIndex: nextSession,
            blockIndex: candidateBlockIndex,
            exerciseIndex: 0
          };
        }
      }
    }

    return null;
  };

  const renderExerciseDetail = (selection) => {
    if (!root) {
      return;
    }

    const plan = state.plan;
    if (!plan) {
      renderEmpty('Loading workout plan...');
      return;
    }

    const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
    const { sessionIndex, blockIndex, exerciseIndex } = selection;
    const session = schedule[sessionIndex];
    const block = session && Array.isArray(session.blocks) ? session.blocks[blockIndex] : undefined;
    const exercise = block && Array.isArray(block.exercises) ? block.exercises[exerciseIndex] : undefined;

    if (!exercise) {
      state.selected = null;
      renderPlanList();
      return;
    }

    teardownHls();
    clearRoot();

    const detail = create('div', 'exercise-detail');
    detail.appendChild(create('h2', 'detail-title', exercise.name || 'Exercise'));

    const mediaWrapper = create('div', 'detail-media');
    if (exercise.videoUrl) {
      const video = document.createElement('video');
      video.className = 'detail-video';
      video.controls = true;
      video.autoplay = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      mediaWrapper.appendChild(video);
      setupVideoPlayback(video, exercise.videoUrl);
    } else if (exercise.imageUrl) {
      const img = document.createElement('img');
      img.className = 'detail-video';
      img.src = exercise.imageUrl;
      img.alt = exercise.name ? exercise.name + ' demonstration' : 'Exercise demo';
      img.loading = 'lazy';
      mediaWrapper.appendChild(img);
    } else {
      mediaWrapper.appendChild(create('p', 'detail-fallback', 'No media available for this exercise.'));
    }

    detail.appendChild(mediaWrapper);

    const metaParts = [];
    if (exercise.sets) metaParts.push(exercise.sets + ' sets');
    if (exercise.reps) metaParts.push(exercise.reps + ' reps');
    if (exercise.duration) metaParts.push(exercise.duration);
    if (exercise.tempo) metaParts.push('tempo ' + exercise.tempo);
    if (exercise.rest) metaParts.push('rest ' + exercise.rest);

    if (metaParts.length || exercise.notes) {
      const meta = create('div', 'detail-meta', metaParts.join(' · '));
      if (exercise.notes) {
        meta.appendChild(document.createElement('br'));
        meta.appendChild(document.createTextNode(exercise.notes));
      }
      detail.appendChild(meta);
    }

    const controls = create('div', 'detail-controls');

    const backButton = createButton('Back to plan', 'secondary');
    backButton.addEventListener('click', () => {
      state.selected = null;
      teardownHls();
      render();
    });
    controls.appendChild(backButton);

    const nextSelection = findNextSelection(selection);
    const nextButton = createButton(nextSelection ? 'Next exercise' : 'Back to summary', '');
    if (nextSelection) {
      nextButton.addEventListener('click', () => {
        state.selected = nextSelection;
        teardownHls();
        render();
      });
    } else {
      nextButton.addEventListener('click', () => {
        state.selected = null;
        teardownHls();
        render();
      });
    }
    controls.appendChild(nextButton);

    detail.appendChild(controls);

    root.appendChild(detail);
  };

  const render = () => {
    if (!root) {
      return;
    }

    if (!state.plan) {
      renderEmpty('Loading workout plan...');
      return;
    }

    if (state.selected) {
      renderExerciseDetail(state.selected);
    } else {
      renderPlanList();
    }
  };

  const setupVideoPlayback = (video, source) => {
    if (!source) {
      return;
    }

    const mime = 'application/vnd.apple.mpegurl';
    if (video.canPlayType && video.canPlayType(mime)) {
      video.src = source;
      requestAnimationFrame(() => {
        video.play?.().catch(() => {});
      });
      return;
    }

    const HlsCtor = window['Hls'];
    if (HlsCtor && typeof HlsCtor.isSupported === 'function' && HlsCtor.isSupported()) {
      const instance = new HlsCtor({ autoStartLoad: true });
      instance.loadSource(source);
      instance.attachMedia(video);
      state.hlsInstance = instance;
      requestAnimationFrame(() => {
        video.play?.().catch(() => {});
      });
      return;
    }

    video.src = source;
    requestAnimationFrame(() => {
      video.play?.().catch(() => {});
    });
  };

  const setPlan = (plan) => {
    state.plan = plan;

    if (!plan) {
      renderEmpty('Loading workout plan...');
      return;
    }

    if (state.selected) {
      const { sessionIndex, blockIndex, exerciseIndex } = state.selected;
      const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
      const session = schedule[sessionIndex];
      const block = session && Array.isArray(session.blocks) ? session.blocks[blockIndex] : undefined;
      const exercise = block && Array.isArray(block.exercises) ? block.exercises[exerciseIndex] : undefined;
      if (!exercise) {
        state.selected = null;
        teardownHls();
      }
    }

    render();
  };

  const extractPlan = (globals) => {
    if (globals && Object.prototype.hasOwnProperty.call(globals, 'toolOutput')) {
      return globals.toolOutput;
    }
    return window.openai && window.openai.toolOutput ? window.openai.toolOutput : null;
  };

  setPlan(extractPlan(window.openai));

  window.addEventListener('openai:set_globals', (event) => {
    const globals = event && event.detail ? event.detail.globals : undefined;
    if (typeof globals === 'undefined') {
      return;
    }
    setPlan(extractPlan(globals));
  });
</script>
`;
