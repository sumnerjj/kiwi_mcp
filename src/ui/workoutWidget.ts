export const WORKOUT_WIDGET_URI = 'ui://kiwi/workout-plan-v2.html';

export const WORKOUT_WIDGET_HTML = `
<div id="kiwi-workout-root" class="app-shell">
  <div class="empty-state">Waiting for a workout plan…</div>
</div>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap');

  :root {
    color-scheme: dark;
    font-family: 'Space Grotesk', 'SF Pro Display', 'Inter', system-ui, -apple-system, sans-serif;
    background-color: #0b0c10;
  }

  body {
    margin: 0;
    padding: 22px;
    min-height: 100vh;
    background:
      radial-gradient(120% 100% at 0% 0%, rgba(86, 112, 255, 0.2), transparent 45%),
      radial-gradient(80% 90% at 100% 10%, rgba(255, 132, 124, 0.14), transparent 35%),
      #0b0c10;
    color: #f3f5fa;
    overflow: auto;
  }

  .app-shell {
    max-width: 960px;
    margin: 0 auto;
    padding: 18px;
    background: rgba(14, 16, 22, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 30px;
    box-shadow: 0 24px 120px rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(10px);
  }

  .plan-shell {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    background: linear-gradient(145deg, rgba(255, 255, 255, 0.02), rgba(255, 255, 255, 0.01));
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 22px;
    padding: 18px;
  }

  .plan-header {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .plan-eyebrow {
    font-size: 12px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #9fb3ff;
    font-weight: 600;
  }

  .plan-tagline {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.6;
    color: #dce2f3;
  }

  .sessions-grid {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .session-card {
    padding: 1.1rem;
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 18px;
    background: rgba(18, 20, 26, 0.9);
  }

  .session-meta {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 0.5rem;
  }

  .session-pill {
    padding: 0.2rem 0.7rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    color: #e8ecf7;
    font-size: 12px;
    font-weight: 600;
  }

  .session-focus {
    font-size: 14px;
    color: #b9c3d6;
  }

  .session-section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .section-title {
    margin: 0.75rem 0 0.2rem;
    font-size: 0.85rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #8f9bb0;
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
    grid-template-columns: 108px 1fr;
    gap: 1rem;
    align-items: center;
    padding: 1rem 0;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }

  .exercise-item:first-child {
    padding-top: 0;
    border-top: none;
  }

  .exercise-item:last-child {
    padding-bottom: 0;
  }

  .exercise-name {
    font-weight: 700;
    font-size: 15px;
    color: #f5f7fd;
  }

  .exercise-details {
    font-size: 13px;
    color: #c4cddd;
  }

  .exercise-notes {
    font-size: 12px;
    color: #9aa6bd;
  }

  .exercise-target {
    font-size: 12px;
    color: #9aa6bd;
  }

  .exercise-media img {
    width: 100%;
    height: 96px;
    border-radius: 16px;
    object-fit: cover;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
  }

  .exercise-detail {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-items: center;
    text-align: center;
    overflow: visible;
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
    border-radius: 24px;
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
    background: linear-gradient(120deg, #586bff, #3f8cff);
    color: #fff;
    font-weight: 700;
    padding: 0.65rem 1.4rem;
    border-radius: 999px;
    cursor: pointer;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    box-shadow: 0 10px 30px rgba(60, 114, 255, 0.35);
  }

  .detail-button.secondary {
    background: rgba(255, 255, 255, 0.08);
    color: #e4e8f3;
    box-shadow: none;
  }

  .detail-button:disabled {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.4);
    cursor: not-allowed;
    box-shadow: none;
  }

  .detail-button:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: 0 14px 36px rgba(60, 114, 255, 0.45);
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

  .empty-state {
    font-size: 0.95rem;
    text-align: center;
    padding: 1.25rem;
    border: 1px dashed rgba(255, 255, 255, 0.18);
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.04);
    color: #cfd7ea;
  }

  @media (prefers-color-scheme: dark) {
    .empty-state {
      border-color: rgba(255, 255, 255, 0.2);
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

      const targetText =
        exercise.target ||
        exercise.targetMuscleGroup ||
        exercise.primaryMuscle ||
        exercise.focusArea ||
        exercise.focus;

      if (targetText) {
        content.appendChild(create('span', 'exercise-target', 'Target: ' + targetText));
      }

      if (exercise.notes) {
        content.appendChild(create('span', 'exercise-notes', exercise.notes));
      }

      item.appendChild(content);

      list.appendChild(item);
    });

    container.appendChild(list);
  };

  const renderSession = (session, sessionIndex) => {
    const card = create('article', 'session-card');

    const meta = create('div', 'session-meta');
    if (session && session.day) {
      meta.appendChild(create('span', 'session-pill', session.day));
    }
    if (session && session.focus) {
      meta.appendChild(create('span', 'session-focus', session.focus));
    }
    if (meta.childNodes.length) {
      card.appendChild(meta);
    }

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

    const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
    if (!schedule.length) {
      renderEmpty('No exercises in this plan yet.');
      return;
    }

    teardownHls();
    clearRoot();

    const shell = create('section', 'plan-shell');

    const header = create('div', 'plan-header');
    header.appendChild(create('span', 'plan-eyebrow', 'Workout Plan'));
    if (plan.summary) {
      header.appendChild(create('p', 'plan-tagline', plan.summary));
    }
    shell.appendChild(header);

    const sessionsContainer = create('section', 'sessions-grid');
    schedule.forEach((session, sessionIndex) => {
      sessionsContainer.appendChild(renderSession(session, sessionIndex));
    });
    shell.appendChild(sessionsContainer);
    root.appendChild(shell);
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
      // renderExerciseDetail(state.selected);
      renderPlanList();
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
