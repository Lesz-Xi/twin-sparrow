import './styles.css';

type Surface = 'landing' | 'app';
type AppScreen = 'today' | 'plan' | 'material' | 'pack' | 'flashcards' | 'quiz' | 'library' | 'profile';
type DemoMode = 'active' | 'firstRun';
type MaterialState = 'ready' | 'pdfSuccess' | 'pdfFailed';
type GenerationState = 'idle' | 'generating' | 'complete';
type FlashcardResult = 'knew' | 'didNotKnow';
type QuizResult = 'correct' | 'partial' | 'wrong';

type TopicStatus = 'today' | 'materialAdded' | 'generated' | 'practiced' | 'reviewNeeded';

type ExamTopic = {
  readonly id: string;
  readonly title: string;
  readonly dateLabel: string;
  readonly status: TopicStatus;
};

type ExamPlan = {
  readonly subject: string;
  readonly examName: string;
  readonly examDate: string;
  readonly daysLeft: number;
  readonly school: string;
  readonly course: string;
  readonly topics: readonly ExamTopic[];
};

type KeyTerm = {
  readonly term: string;
  readonly meaning: string;
};

type Flashcard = {
  readonly front: string;
  readonly back: string;
};

type MultipleChoiceQuestion = {
  readonly kind: 'multipleChoice';
  readonly id: string;
  readonly question: string;
  readonly choices: readonly string[];
  readonly answerIndex: number;
  readonly explanation: string;
};

type ShortAnswerQuestion = {
  readonly kind: 'shortAnswer';
  readonly id: string;
  readonly question: string;
  readonly suggestedAnswer: string;
};

type QuizQuestion = MultipleChoiceQuestion | ShortAnswerQuestion;

type StudyPack = {
  readonly topic: string;
  readonly sourceLabel: string;
  readonly explanation: string;
  readonly reviewer: readonly string[];
  readonly keyTerms: readonly KeyTerm[];
  readonly flashcards: readonly Flashcard[];
  readonly quiz: readonly QuizQuestion[];
};

type PrototypeState = {
  surface: Surface;
  screen: AppScreen;
  demoMode: DemoMode;
  materialState: MaterialState;
  generationState: GenerationState;
  flashcardIndex: number;
  flashcardRevealed: boolean;
  flashcardResults: readonly FlashcardResult[];
  selectedMcqIndex: number | null;
  shortAnswerResult: QuizResult | null;
};

const examPlan: ExamPlan = {
  subject: 'Rizal Course',
  examName: 'Prelim Exam',
  examDate: 'July 12',
  daysLeft: 9,
  school: 'Davao City college pilot',
  course: 'BS Information Technology',
  topics: [
    { id: 'today', title: 'Noli Me Tangere: Social Cancer and Colonial Society', dateLabel: 'Today', status: 'today' },
    { id: 'tomorrow', title: 'Rizal, reform, and propaganda movement', dateLabel: 'Tomorrow', status: 'materialAdded' },
    { id: 'review', title: 'Final mixed review and weak items', dateLabel: '2 days before exam', status: 'reviewNeeded' },
  ],
};

const studyPack: StudyPack = {
  topic: 'Noli Me Tangere: Social Cancer and Colonial Society',
  sourceLabel: 'Generated from pasted class notes + simulated PDF handout',
  explanation:
    'Ang Noli Me Tangere ay hindi lang novel; parang exam lens siya para makita kung paano gumagana ang colonial society. Ipinakita ni Rizal ang abuso, social hierarchy, at takot sa pagbabago through characters and institutions.',
  reviewer: [
    'Remember the title: “Touch Me Not” signals a hidden social illness that society refuses to confront.',
    'Ibarra represents reform through education and civic improvement, but he is constrained by colonial power.',
    'Padre Damaso and other friars show how religious authority can become political and social control.',
    'Sisa, Crispin, and Basilio reveal how ordinary families carry the cost of institutional abuse.',
  ],
  keyTerms: [
    { term: 'Social cancer', meaning: 'A deep disease in society: corruption, abuse, fear, and silence.' },
    { term: 'Reform', meaning: 'Change through education, civic action, and public reasoning.' },
    { term: 'Colonial hierarchy', meaning: 'A social order where power depends on race, class, church, and office.' },
  ],
  flashcards: [
    { front: 'What is the main social problem exposed by Noli Me Tangere?', back: 'A colonial society with corruption, abuse of power, social inequality, and silence around injustice.' },
    { front: 'What does Ibarra’s character usually represent?', back: 'Educated reform: the hope that society can improve through learning, civic work, and reason.' },
    { front: 'Why are Sisa, Crispin, and Basilio important?', back: 'They show the human cost of abuse and how ordinary families suffer under unjust institutions.' },
  ],
  quiz: [
    {
      kind: 'multipleChoice',
      id: 'q1',
      question: 'Which idea best explains “social cancer” in Noli Me Tangere?',
      choices: ['A medical epidemic', 'A hidden illness in society', 'A military strategy', 'A romantic conflict'],
      answerIndex: 1,
      explanation: 'Correct: Rizal used the idea to expose deep social illness and institutional abuse.',
    },
    {
      kind: 'shortAnswer',
      id: 'q2',
      question: 'In 2–3 sentences, explain why Ibarra’s reform effort becomes difficult.',
      suggestedAnswer:
        'Ibarra wants reform through education and civic projects, but powerful colonial and religious authorities resist change. His effort becomes difficult because the system protects itself and punishes people who challenge it.',
    },
  ],
};

let state: PrototypeState = {
  surface: 'landing',
  screen: 'today',
  demoMode: 'active',
  materialState: 'ready',
  generationState: 'idle',
  flashcardIndex: 0,
  flashcardRevealed: false,
  flashcardResults: [],
  selectedMcqIndex: null,
  shortAnswerResult: null,
};

const root = document.querySelector<HTMLDivElement>('#app');

if (!root) {
  throw new Error('Missing #app root element.');
}

const setState = (patch: Partial<PrototypeState>): void => {
  state = { ...state, ...patch };
  render();
};

const routeTo = (screen: AppScreen): void => {
  setState({ surface: 'app', screen });
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const statusLabel = (status: TopicStatus): string => {
  const labels: Record<TopicStatus, string> = {
    today: 'Today',
    materialAdded: 'Material ready',
    generated: 'Study pack generated',
    practiced: 'Practiced',
    reviewNeeded: 'Review needed',
  };
  return labels[status];
};

const renderLanding = (): string => `
  <main class="landing paper-bg" id="landing">
    <section class="hero-shell">
      <nav class="topbar" aria-label="Primary">
        <div class="brand-mark"><span>Isko</span>Lab</div>
        <div class="topbar-actions">
          <button class="ghost-button" data-action="open-app" type="button">View app dashboard</button>
          <button class="primary-button compact" data-action="open-plan" type="button">Start plan</button>
        </div>
      </nav>

      <div class="hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">Exam prep for Filipino college students</p>
          <h1>Know what to study today. Practice before exam day.</h1>
          <p class="hero-lede">
            IskoLab turns exam dates, topics, and real class material into a daily Taglish study pack with flashcards, quiz, and saved review.
          </p>
          <div class="hero-actions">
            <button class="primary-button" data-action="open-app" type="button">Open prototype</button>
            <button class="secondary-button" data-action="scroll-flow" type="button">See the 4-feature loop</button>
          </div>
          <div class="trust-strip" aria-label="MVP boundaries">
            <span>4-feature MVP</span>
            <span>Mocked AI</span>
            <span>Mobile PWA</span>
          </div>
        </div>

        <aside class="phone-preview" aria-label="IskoLab app preview">
          <div class="phone-status"><span>Today</span><strong>${examPlan.daysLeft} days</strong></div>
          <div class="preview-card active">
            <p class="micro-label">TODAY’S TOPIC</p>
            <h2>${studyPack.topic}</h2>
            <p>Paste notes or upload PDF, then generate a Taglish study pack.</p>
            <button class="primary-button full" data-action="open-material" type="button">Study today’s topic</button>
          </div>
          <div class="mini-flow" aria-hidden="true">
            <span>Exam date</span><span>Material</span><span>Study pack</span><span>Practice</span>
          </div>
        </aside>
      </div>
    </section>

    <section class="section-shell" id="flow">
      <div class="section-heading">
        <p class="eyebrow">The product loop</p>
        <h2>One focused path, not a student super-app.</h2>
      </div>
      <div class="feature-grid">
        ${[
          ['01', 'Exam Countdown Planner', 'Create an exam plan, topics, schedule, and countdown.'],
          ['02', 'Add Material Per Topic', 'Paste notes or simulate PDF extraction with fallback states.'],
          ['03', 'Generate Taglish Study Pack', 'One study object: explanation, reviewer, key terms, flashcards, quiz.'],
          ['04', 'Practice + Saved Review', 'Flashcards, mixed quiz, weak items, and return-before-exam review.'],
        ]
          .map(
            ([number, title, body]) => `
              <article class="feature-card thin-card">
                <span class="number-tag">${number}</span>
                <h3>${title}</h3>
                <p>${body}</p>
              </article>
            `,
          )
          .join('')}
      </div>
    </section>

    <section class="section-shell proof-band">
      <div>
        <p class="eyebrow">Prototype goal</p>
        <h2>A Davao student should understand the app in under 60 seconds.</h2>
      </div>
      <button class="primary-button" data-action="open-app" type="button">Enter app dashboard</button>
    </section>
  </main>
`;

const navItem = (screen: AppScreen, label: string): string => `
  <button class="nav-item ${state.screen === screen ? 'is-active' : ''}" data-screen="${screen}" type="button">${label}</button>
`;

const renderAppShell = (): string => `
  <main class="app-stage paper-bg-strong">
    <header class="prototype-header">
      <button class="ghost-button" data-action="open-landing" type="button">← Landing page</button>
      <div class="mode-toggle" aria-label="Prototype state">
        <button class="toggle-pill ${state.demoMode === 'active' ? 'is-active' : ''}" data-mode="active" type="button">Active exam</button>
        <button class="toggle-pill ${state.demoMode === 'firstRun' ? 'is-active' : ''}" data-mode="firstRun" type="button">First run</button>
      </div>
    </header>

    <section class="app-frame" aria-label="IskoLab mobile PWA prototype">
      <header class="app-top">
        <div>
          <p class="micro-label">ISKOLAB</p>
          <h1>${state.demoMode === 'firstRun' ? 'Create your first exam plan' : 'Today’s study path'}</h1>
        </div>
        <button class="profile-chip" data-screen="profile" type="button" aria-label="Open profile">JP</button>
      </header>

      <nav class="app-tabs" aria-label="App dashboard">
        ${navItem('today', 'Today')}
        ${navItem('plan', 'Plan')}
        ${navItem('material', 'Material')}
        ${navItem('pack', 'Pack')}
        ${navItem('library', 'Library')}
      </nav>

      ${renderScreen()}
    </section>
  </main>
`;

const renderScreen = (): string => {
  if (state.demoMode === 'firstRun' && state.screen === 'today') {
    return renderFirstRun();
  }

  const screens: Record<AppScreen, () => string> = {
    today: renderToday,
    plan: renderPlan,
    material: renderMaterial,
    pack: renderPack,
    flashcards: renderFlashcards,
    quiz: renderQuiz,
    library: renderLibrary,
    profile: renderProfile,
  };

  return screens[state.screen]();
};

const renderFirstRun = (): string => `
  <section class="screen-stack">
    <div class="empty-study thin-card">
      <p class="micro-label">FIRST RUN</p>
      <h2>Start with the exam date.</h2>
      <p>No dashboard clutter yet. IskoLab begins by asking what exam you are preparing for.</p>
      <button class="primary-button full" data-screen="plan" type="button">Create exam plan</button>
    </div>
    <div class="thin-card note-card">
      <strong>Why this matters</strong>
      <p>The planner becomes the daily engine: exam date → today’s topic → material → study pack → practice.</p>
    </div>
  </section>
`;

const renderToday = (): string => `
  <section class="screen-stack">
    <article class="countdown-card graphite-card">
      <div>
        <p class="micro-label">${examPlan.examName}</p>
        <h2>${examPlan.subject}</h2>
        <p>${examPlan.school} · ${examPlan.course}</p>
      </div>
      <div class="countdown-number"><strong>${examPlan.daysLeft}</strong><span>days left</span></div>
    </article>

    <article class="today-card thin-card-emphasis">
      <p class="micro-label">TODAY’S TOPIC</p>
      <h2>${studyPack.topic}</h2>
      <p>Material is ready. Generate or reopen the Taglish study pack, then practice before the exam.</p>
      <div class="button-row">
        <button class="primary-button" data-screen="material" type="button">Study today’s topic</button>
        <button class="secondary-button" data-screen="pack" type="button">Open pack</button>
      </div>
    </article>

    <div class="two-card-row">
      <article class="thin-card compact-card">
        <p class="micro-label">WEAK ITEMS</p>
        <strong>2 need review</strong>
        <p>Social cancer, colonial hierarchy</p>
      </article>
      <article class="thin-card compact-card">
        <p class="micro-label">RECENT PACK</p>
        <strong>Noli reviewer</strong>
        <p>Generated 18 min ago</p>
      </article>
    </div>
  </section>
`;

const renderPlan = (): string => `
  <section class="screen-stack">
    <article class="thin-card form-card">
      <p class="micro-label">EXAM COUNTDOWN PLANNER</p>
      <h2>Convert coverage into a study schedule.</h2>
      <label>Subject<input value="${examPlan.subject}" readonly /></label>
      <label>Exam name<input value="${examPlan.examName}" readonly /></label>
      <label>Exam date<input value="${examPlan.examDate}" readonly /></label>
      <label>Topics<textarea readonly>Noli Me Tangere: Social Cancer and Colonial Society\nRizal and the reform movement\nFinal mixed review</textarea></label>
      <button class="primary-button full" data-screen="today" type="button">Create study plan</button>
    </article>

    <article class="thin-card schedule-card">
      <p class="micro-label">SCHEDULE PREVIEW</p>
      ${examPlan.topics
        .map(
          (topic) => `
            <div class="schedule-row">
              <span>${topic.dateLabel}</span>
              <strong>${topic.title}</strong>
              <em>${statusLabel(topic.status)}</em>
            </div>
          `,
        )
        .join('')}
    </article>
  </section>
`;

const renderMaterial = (): string => `
  <section class="screen-stack">
    <article class="thin-card form-card">
      <p class="micro-label">ADD MATERIAL</p>
      <h2>Attach real class material to today’s topic.</h2>
      <label>Paste class notes<textarea readonly>Rizal exposes the sickness of colonial society through the novel. Institutions protect power; families like Sisa’s carry the cost.</textarea></label>
      <div class="upload-zone ${state.materialState === 'pdfFailed' ? 'is-error' : ''}">
        <p class="micro-label">PDF UPLOAD</p>
        ${renderMaterialState()}
        <div class="button-row">
          <button class="secondary-button" data-action="pdf-success" type="button">Simulate success</button>
          <button class="secondary-button" data-action="pdf-failed" type="button">Simulate failure</button>
        </div>
      </div>
      <label>Language preference<input value="Taglish" readonly /></label>
      <button class="primary-button full" data-action="generate-pack" type="button">Generate study pack</button>
    </article>
    ${renderGenerationOverlay()}
  </section>
`;

const renderMaterialState = (): string => {
  if (state.materialState === 'pdfSuccess') {
    return '<strong>PDF extracted successfully.</strong><p>8 pages · 6,420 characters extracted.</p>';
  }
  if (state.materialState === 'pdfFailed') {
    return '<strong>We couldn’t read this PDF clearly.</strong><p>Paste the text instead so IskoLab can still make your study pack.</p>';
  }
  return '<strong>Rizal_notes_prelim.pdf</strong><p>Ready to simulate extraction state.</p>';
};

const renderGenerationOverlay = (): string => {
  if (state.generationState === 'idle') {
    return '';
  }

  const isGenerating = state.generationState === 'generating';
  return `
    <aside class="generation-panel graphite-card">
      <p class="micro-label">STUDY PACK GENERATION</p>
      <h2>${isGenerating ? 'Building from your material…' : 'Study pack ready'}</h2>
      <p>${isGenerating ? 'Extracting key terms, reviewer points, flashcards, and mixed quiz.' : 'Generated from your uploaded material. Check your module or professor when unsure.'}</p>
      <div class="progress-line"><span style="width:${isGenerating ? '62%' : '100%'}"></span></div>
      ${isGenerating ? '' : '<button class="primary-button full" data-screen="pack" type="button">Open study pack</button>'}
    </aside>
  `;
};

const renderPack = (): string => `
  <section class="screen-stack">
    <article class="thin-card study-pack-card">
      <p class="micro-label">TAGLISH STUDY PACK</p>
      <h2>${studyPack.topic}</h2>
      <p class="source-note">${studyPack.sourceLabel}. Check your module or professor when unsure.</p>
      <h3>Simple explanation</h3>
      <p>${studyPack.explanation}</p>
      <h3>Exam reviewer</h3>
      <ul>${studyPack.reviewer.map((point) => `<li>${point}</li>`).join('')}</ul>
      <h3>Key terms</h3>
      <div class="term-grid">${studyPack.keyTerms
        .map((term) => `<div><strong>${term.term}</strong><span>${term.meaning}</span></div>`)
        .join('')}</div>
    </article>
    <div class="button-row sticky-actions">
      <button class="primary-button" data-screen="flashcards" type="button">Practice flashcards</button>
      <button class="secondary-button" data-screen="quiz" type="button">Take mixed quiz</button>
    </div>
  </section>
`;

const renderFlashcards = (): string => {
  const card = studyPack.flashcards[state.flashcardIndex];
  if (!card) {
    return '<section class="screen-stack"><article class="thin-card"><h2>No flashcards available.</h2></article></section>';
  }

  return `
    <section class="screen-stack practice-screen">
      <div class="practice-meta"><span>Card ${state.flashcardIndex + 1} / ${studyPack.flashcards.length}</span><span>${state.flashcardResults.length} marked</span></div>
      <article class="flashcard-surface graphite-card">
        <p class="micro-label">FLASHCARD</p>
        <h2>${card.front}</h2>
        ${state.flashcardRevealed ? `<div class="answer-box"><strong>Answer</strong><p>${card.back}</p></div>` : '<p>Think first, then reveal the answer.</p>'}
      </article>
      <div class="button-row">
        <button class="secondary-button" data-action="reveal-card" type="button">Reveal answer</button>
        <button class="primary-button" data-action="mark-knew" type="button">Knew</button>
        <button class="secondary-button" data-action="mark-did-not-know" type="button">Did not know</button>
      </div>
    </section>
  `;
};

const renderQuiz = (): string => {
  const mcq = studyPack.quiz.find((question): question is MultipleChoiceQuestion => question.kind === 'multipleChoice');
  const shortAnswer = studyPack.quiz.find((question): question is ShortAnswerQuestion => question.kind === 'shortAnswer');

  if (!mcq || !shortAnswer) {
    return '<section class="screen-stack"><article class="thin-card"><h2>No quiz available.</h2></article></section>';
  }

  return `
    <section class="screen-stack practice-screen">
      <article class="thin-card quiz-card">
        <p class="micro-label">MIXED QUIZ · MCQ</p>
        <h2>${mcq.question}</h2>
        <div class="choice-list">
          ${mcq.choices
            .map(
              (choice, index) => `
                <button class="choice ${state.selectedMcqIndex === index ? 'is-selected' : ''}" data-choice="${index}" type="button">
                  ${choice}
                </button>
              `,
            )
            .join('')}
        </div>
        ${state.selectedMcqIndex === null ? '' : `<p class="feedback ${state.selectedMcqIndex === mcq.answerIndex ? 'is-good' : 'is-warn'}">${mcq.explanation}</p>`}
      </article>

      <article class="thin-card quiz-card">
        <p class="micro-label">SHORT ANSWER · SELF MARK</p>
        <h2>${shortAnswer.question}</h2>
        <textarea readonly>Ibarra’s reform is blocked because institutions protect colonial power and punish challenge.</textarea>
        <div class="answer-box light"><strong>Suggested answer</strong><p>${shortAnswer.suggestedAnswer}</p></div>
        <div class="button-row">
          <button class="secondary-button ${state.shortAnswerResult === 'correct' ? 'is-selected' : ''}" data-short="correct" type="button">Correct</button>
          <button class="secondary-button ${state.shortAnswerResult === 'partial' ? 'is-selected' : ''}" data-short="partial" type="button">Partial</button>
          <button class="secondary-button ${state.shortAnswerResult === 'wrong' ? 'is-selected' : ''}" data-short="wrong" type="button">Wrong</button>
        </div>
      </article>
    </section>
  `;
};

const renderLibrary = (): string => `
  <section class="screen-stack">
    <article class="thin-card library-card">
      <p class="micro-label">SAVED REVIEW</p>
      <h2>Return before exam day.</h2>
      <div class="saved-pack">
        <div>
          <strong>${studyPack.topic}</strong>
          <p>${examPlan.subject} · Generated today · 2 weak items</p>
        </div>
        <button class="secondary-button" data-screen="pack" type="button">Open</button>
      </div>
      <div class="saved-pack">
        <div>
          <strong>Rizal and reform movement</strong>
          <p>${examPlan.subject} · Material added · Not practiced</p>
        </div>
        <button class="secondary-button" data-screen="material" type="button">Continue</button>
      </div>
    </article>
  </section>
`;

const renderProfile = (): string => `
  <section class="screen-stack">
    <article class="thin-card form-card">
      <p class="micro-label">MINIMAL PROFILE</p>
      <h2>Enough context for the pilot, not full onboarding.</h2>
      <label>Name<input value="Jan Paolo" readonly /></label>
      <label>School<input value="Davao City college pilot" readonly /></label>
      <label>Course<input value="BS Information Technology" readonly /></label>
    </article>
  </section>
`;

const render = (): void => {
  root.innerHTML = state.surface === 'landing' ? renderLanding() : renderAppShell();
};

const getButton = (target: EventTarget | null): HTMLElement | null => {
  return target instanceof HTMLElement ? target.closest('button') : null;
};

root.addEventListener('click', (event) => {
  const button = getButton(event.target);
  if (!button) {
    return;
  }

  const screen = button.dataset.screen as AppScreen | undefined;
  if (screen) {
    routeTo(screen);
    return;
  }

  const mode = button.dataset.mode as DemoMode | undefined;
  if (mode) {
    setState({ demoMode: mode, screen: 'today' });
    return;
  }

  const choice = button.dataset.choice;
  if (choice !== undefined) {
    setState({ selectedMcqIndex: Number(choice) });
    return;
  }

  const short = button.dataset.short as QuizResult | undefined;
  if (short) {
    setState({ shortAnswerResult: short });
    return;
  }

  const action = button.dataset.action;
  switch (action) {
    case 'open-app':
      routeTo('today');
      break;
    case 'open-plan':
      routeTo('plan');
      break;
    case 'open-material':
      routeTo('material');
      break;
    case 'open-landing':
      setState({ surface: 'landing' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'scroll-flow':
      document.querySelector('#flow')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    case 'pdf-success':
      setState({ materialState: 'pdfSuccess' });
      break;
    case 'pdf-failed':
      setState({ materialState: 'pdfFailed' });
      break;
    case 'generate-pack':
      setState({ generationState: 'generating' });
      window.setTimeout(() => setState({ generationState: 'complete' }), 900);
      break;
    case 'reveal-card':
      setState({ flashcardRevealed: true });
      break;
    case 'mark-knew':
    case 'mark-did-not-know': {
      const result: FlashcardResult = action === 'mark-knew' ? 'knew' : 'didNotKnow';
      const nextIndex = Math.min(state.flashcardIndex + 1, studyPack.flashcards.length - 1);
      setState({
        flashcardResults: [...state.flashcardResults, result],
        flashcardIndex: nextIndex,
        flashcardRevealed: false,
      });
      break;
    }
    default:
      break;
  }
});

render();
