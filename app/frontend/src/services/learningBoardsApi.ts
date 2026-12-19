/**
 * Learning Boards API Service
 * Handles fetching learning board courses, chapters, and screens from the backend
 */

import { API_BASE_URL as API_ROOT } from '../config/api';
import { fetchWithReadCache } from './requestCache';
const API_BASE = `${API_ROOT}/learning-boards`;

export interface LearningBoardCourse {
  id: string;
  courseId: string;
  course: string;
  courseLevel?: string;
  totalModules: number;
  createdAt: string;
  updatedAt: string;
}

export interface LearningBoardChapter {
  id: string;
  courseId: string;
  module: number;
  chapter: number;
  moduleTitle?: string;
  chapterTitle: string;
  presentationMode?: string;
  screensCount: number;
  manifestData?: string;
  practicalId?: string;
  practicalCategory?: string | null;
  practicalStatus?: string | null;
  source?: 'chapter' | 'practical' | string;
  createdAt: string;
  updatedAt: string;
}

export interface LearningBoardScreen {
  screen: number;
  title: string;
  type: string;
  template?: string;
  eyebrow?: string;
  durationSeconds?: number;
  narratorSegment?: string;
  narration?: {
    text: string;
    durationSeconds?: number;
  };
  audio?: {
    url: string;
    mimeType?: string;
    durationSeconds?: number;
    voice?: string | null;
    model?: string | null;
    sourceHash?: string | null;
  } | null;
  keyIdea?: {
    title: string;
    text: string;
  };
  content?: {
    html?: string;
    css?: string;
    json?: any;
  };
}

export type LearningBoardAssessmentQuestion = {
  id: number;
  type: 'multiple-choice';
  question: string;
  options: string[];
  correctOption: number;
  explanation: string;
} | {
  id: number;
  type: 'case-study';
  question: string;
  explanation: string;
} | {
  id: number;
  type: 'code-output';
  question: string;
  language: string;
  code: string;
  expectedOutput: string;
  explanation: string;
} | {
  id: number;
  type: 'code-challenge';
  question: string;
  language?: string | null;
  code?: string | null;
  explanation: string;
};

export interface LearningBoardAssessment {
  passingScore: number;
  questions: LearningBoardAssessmentQuestion[];
}

export interface LearningBoardChapterData {
  courseId: string;
  course: string;
  module: number;
  moduleTitle?: string;
  chapter: number;
  chapterTitle: string;
  learningObjectives?: string[];
  keyConcepts?: string[];
  handsOn?: {
    title: string;
    instructions: string;
    starterCode?: string | null;
    expectedOutput?: string;
    checklist: string[];
  } | null;
  assessment?: LearningBoardAssessment | null;
  practical?: LearningBoardPractical | null;
  screens: LearningBoardScreen[];
}

export interface LearningBoardProgress {
  id?: string;
  userId?: string;
  courseId: string;
  lessonId: string;
  module: number;
  chapter: number;
  explicitComplete: boolean;
  watched: boolean;
  practicalsComplete: boolean;
  assessmentPassed: boolean;
  score?: number | null;
  studySeconds: number;
  notes?: string | null;
  completedAt?: string | null;
}

export interface AssessmentAnswerEvaluation {
  isCorrect: boolean;
  feedback: string;
  guidance: string;
  keyPointsMissed: string[];
  evaluationSource?: 'assessment-key' | string;
  confidence?: 'high' | 'review-needed' | string;
}

export interface PracticalGradeCheck {
  checkId: string;
  passed: boolean;
  message: string;
  type: string;
}

export interface PracticalGradeResult {
  passed: boolean;
  stdout?: string;
  stderr?: string;
  phase?: string;
  checks: PracticalGradeCheck[];
  taskResults: Array<{ taskId: string; passed: boolean }>;
}

export interface LearningBoardPracticalFile {
  id?: string;
  path: string;
  content: string;
}

export interface LearningBoardPracticalTest {
  id?: string;
  type: string;
}

export interface LearningBoardPracticeCheck {
  id: string;
  type: string;
  taskId?: string;
  expected?: string;
  passCondition?: string | Record<string, string | number | boolean>;
  matchMode?: string;
  variableCheck?: { name: string; expected?: string | number | boolean };
}

export interface LearningBoardPracticalSimulation {
  steps: Array<{
    action: string;
    output: string;
  }>;
}

export interface LearningBoardPredictionOption {
  id: string;
  label: string;
  isCorrect: boolean;
  feedback: string;
}

export interface LearningBoardPredictionQuestion {
  id: string;
  prompt: string;
  options: LearningBoardPredictionOption[];
}

export interface CodeWalkthroughSegment {
  taskId?: string;
  stepNumber: number;
  phase?: 'orientation' | 'worked_example' | 'guided_practice' | 'verification' | 'transfer' | string;
  title?: string;
  displayText?: string;
  speakerText: string;
  codeLine: string;
  file?: string;
  terminalCommands?: string[];
  terminalOutput?: string;
  explanation?: string;
  learnerPrompt?: string;
  commonMistake?: string;
  recap?: string;
  teacherPrompt?: string;
  realWorldExample?: string;
  checkQuestion?: string;
  predictionQuestion?: LearningBoardPredictionQuestion;
  pauseForLearner?: boolean;
  durationSeconds?: number;
}

export interface PracticalTeachingStep {
  stepNumber: number;
  phase?: 'orientation' | 'worked_example' | 'guided_practice' | 'verification' | 'transfer' | string;
  title?: string;
  displayText: string;
  speakerText: string;
  explanation: string;
  learnerPrompt?: string;
  commonMistake?: string;
  recap?: string;
  predictionQuestion?: LearningBoardPredictionQuestion;
  durationSeconds?: number;
}

export interface PracticalTeachingPlaylistStep {
  id: string;
  title: string;
  category: string;
  description: string;
  durationSeconds: number;
  learningGoal: string;
  narratorScript: string;
  workedExample: string;
  scenario: string;
  learnerPrompt: string;
  commonMistake: string;
  recap: string;
  codeSteps: number[];
  phase?: 'orientation' | 'grounding' | 'walkthrough' | 'practice' | 'transfer' | string;
  activityStepIds?: string[];
  lessonScreenIds?: string[];
  teachingStepNumbers?: number[];
  interactionGate?: string;
  completionAction?: string;
}

export interface PracticalLessonScreenContext {
  id: string;
  order: number;
  title: string;
  summary: string;
}

export interface PracticalLessonContext {
  courseIntroduction?: string;
  chapterIntroduction?: string;
  learningObjectives?: string[];
  keyConcepts?: string[];
  lessonScreens?: PracticalLessonScreenContext[];
}

export interface PracticalTeachViewOpening {
  subtitle: string;
  inThisPractical: string;
  comingUp: string;
  whyItMatters: string;
  quickOrientation: string[];
  keyConcepts: Array<{
    title: string;
    description: string;
  }>;
  conceptMap: {
    title: string;
    subtitle: string;
    nodes: Array<{
      label: string;
      value: string;
    }>;
  };
  gettingReady: string;
}

export interface PracticalActivityMapping {
  activityStepId: string;
  order: number;
  sourceTitle?: string;
  taskId?: string | null;
  teachingStepNumbers?: number[];
  lessonScreenIds?: string[];
  concepts?: string[];
}

export interface PracticalTeacherContext {
  persona?: string;
  opening: string;
  realWorldContext: string;
  learningPromise: string;
  interactionRules?: string[];
}

export interface PracticalTeaching {
  learningGoal: string;
  teacherTalk: string;
  chapterConnection?: string;
  conceptExplanation?: string;
  realWorldExample: string;
  workedExample?: string;
  guidedSteps: string[];
  questions: string[];
  expectedObservations: string[];
  commonMistakes?: string[];
  feedback?: {
    success?: string;
    misconception?: string;
    retry?: string;
  };
  recap: string;
  transferTask?: string;
  waitForLearner: boolean;
  estimatedMinutes?: number;
}

export interface LearningBoardPracticalWorkspace {
  type: 'terminal' | 'cloud' | 'scenario' | 'research' | string;
  terminal?: {
    entryFile?: string;
    editableFiles?: string[];
    readOnlyFiles?: string[];
    runCommands?: string[];
    compileCommands?: string[];
    stdin?: string;
    expectedArtifacts?: string[];
    language?: string;
    runtime?: string;
  };
  cloud?: {
    profile?: string;
    surface?: string;
    projectId?: string;
    provider?: string;
    region?: string;
    initialResources?: Record<string, unknown>[];
    allowedActions?: Record<string, unknown>[];
    forbiddenActions?: string[];
    commandTemplates?: Record<string, unknown>[];
    expectedState?: Record<string, unknown>[];
    verificationChecks?: Record<string, unknown>[];
  };
  scenario?: {
    subtype?: string;
    context?: string;
    items?: Record<string, unknown>[];
    options?: Record<string, unknown>[];
    constraints?: string[];
    decisionFields?: Record<string, unknown>[];
    outcomeRules?: Record<string, unknown>[];
    rubric?: Record<string, unknown>[];
    exportArtifact?: Record<string, unknown>;
  };
  research?: {
    investigationQuestion?: string;
    hypothesisPrompt?: string;
    sources?: Record<string, unknown>[];
    datasets?: Record<string, unknown>[];
    requiredObservations?: Record<string, unknown>[];
    analysisOperations?: Record<string, unknown>[];
    calculationRules?: Record<string, unknown>[];
    conclusionPrompt?: string;
    evidenceRequirements?: Record<string, unknown>[];
    rubric?: Record<string, unknown>[];
  };
}

export interface LearningBoardPracticalTeachingModel {
  opening?: string;
  steps?: PracticalTeachingStep[];
  playlist?: PracticalTeachingPlaylistStep[];
  taskGuidance?: Record<string, unknown>[];
  hints?: Record<string, unknown>[];
  checkpoints?: Record<string, unknown>[];
  recap?: string;
  transferTask?: string;
}

export interface PracticalInlineSuggestion {
  id: string;
  label: string;
  text: string;
  insertionText?: string;
}

export interface LearningBoardPracticalTask {
  id: string;
  databaseId?: string;
  title?: string | null;
  instruction: string;
  narratorGuide?: string | null;
  teaching?: PracticalTeaching | null;
  requiredConcepts: string[];
  hints: string[];
  inlineSuggestions?: PracticalInlineSuggestion[];
  interactiveExercise?: {
    type: 'binary_conversion';
    prompt: string;
    expectedAnswer: string;
    acceptedAnswers?: string[];
    explanation?: string;
  };
  simulation?: LearningBoardPracticalSimulation;
  tests: LearningBoardPracticalTest[];
  checkIds?: string[];
}

export interface LearningBoardPractical {
  id?: string;
  courseId?: string;
  module?: number;
  chapter?: number;
  category?: string | null;
  activityKind?: 'terminal_code_along' | 'cloud_console_walkthrough' | 'evidence_inquiry' | 'binary_exercise' | 'algorithm_design' | 'design_decision' | 'scenario_analysis' | 'guided_exercise' | string | null;
  sourceCategory?: string | null;
  experienceType?: 'terminal_coding_lab' | 'scenario_simulator' | 'research_evidence_lab' | 'cloud_console_lab' | string | null;
  categoryDecision?: {
    status?: 'accepted' | 'reclassified' | 'needs_review' | 'rejected' | string;
    sourceCategory?: string | null;
    finalCategory?: string | null;
    experienceType?: string | null;
    confidence?: number;
    reason?: string;
    signals?: string[];
  } | null;
  categoryProfile?: {
    experience?: string;
    workspaceFamily?: string;
    defaultMode?: string;
    learnerArtifact?: string;
    teacherRole?: string;
  } | null;
  experience?: {
    experienceType?: string;
    workspaceFamily?: string;
    learnerArtifact?: string;
    requiredUi?: string[];
  } | null;
  workspace?: LearningBoardPracticalWorkspace | null;
  teaching?: LearningBoardPracticalTeachingModel | null;
  labType?: string | null;
  mode: string;
  sourceActivity?: string | null;
  sourceKey?: string | null;
  sourcePath?: string | null;
  sourceContent?: string | null;
  sourceHash?: string | null;
  metadata?: Record<string, unknown>;
  origin?: 'source' | 'manifest' | 'generated' | string;
  publicationStatus?: 'source_only' | 'compatibility_fallback' | 'published' | string;
  source?: string;
  sourceDetails?: Record<string, unknown>;
  status?: 'source_only' | 'compatibility_fallback' | 'published' | string;
  version?: number | string | null;
  schemaVersion?: number | string | null;
  generatorVersion?: string | null;
  classifierVersion?: string | null;
  summary?: string | null;
  teachViewOpening?: PracticalTeachViewOpening | null;
  level?: string | null;
  language?: string | null;
  runtime?: string | null;
  title: string;
  objectives?: string[];
  instructions?: string | null;
  narratorGuide?: string | null;
  teacher?: PracticalTeacherContext | null;
  codeWalkthrough?: CodeWalkthroughSegment[];
  teachingPlaylist?: PracticalTeachingPlaylistStep[];
  teachingSteps?: PracticalTeachingStep[];
  lessonContext?: PracticalLessonContext | null;
  activityMapping?: PracticalActivityMapping[];
  completionRule: string;
  checks?: LearningBoardPracticalTest[];
  practiceChecks?: LearningBoardPracticeCheck[];
  hints?: Record<string, unknown>[];
  evidence?: Record<string, unknown>[];
  environment?: Record<string, unknown> | null;
  safety?: Record<string, unknown> | null;
  cleanup?: Record<string, unknown> | null;
  completionRules?: Record<string, unknown> | null;
  generator?: Record<string, unknown> | null;
  files: LearningBoardPracticalFile[];
  tasks: LearningBoardPracticalTask[];
}

class LearningBoardsApiService {
  /**
   * Get all available learning board courses
   */
  async getCourses(): Promise<LearningBoardCourse[]> {
    const response = await fetchWithReadCache(`${API_BASE}/boards`);
    if (!response.ok) {
      throw new Error(`Failed to fetch learning board courses: ${response.statusText}`);
    }
    const data = await response.json();
    return data.data?.courses || [];
  }

  /**
   * Get chapters for a specific course
   */
  async getCourseChapters(courseId: string): Promise<{ course: LearningBoardCourse; chapters: LearningBoardChapter[] }> {
    const response = await fetchWithReadCache(`${API_BASE}/boards/${courseId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch course chapters: ${response.statusText}`);
    }
    const data = await response.json();
    return {
      course: data.data?.course,
      chapters: data.data?.chapters || [],
    };
  }

  /**
   * Get a specific chapter with all its screens
   */
  async getChapter(courseId: string, module: number, chapter: number): Promise<LearningBoardChapterData> {
    const response = await fetchWithReadCache(`${API_BASE}/boards/${courseId}/${module}/${chapter}`);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `Failed to fetch chapter: ${response.statusText}`);
      Object.assign(error, {status: response.status, data});
      throw error;
    }
    if (!data.success) {
      const error = new Error(data.error || 'Failed to fetch chapter');
      Object.assign(error, {data});
      throw error;
    }
    return data.data;
  }

  async getProgress(courseId: string, module: number, chapter: number): Promise<LearningBoardProgress | null> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/board-progress/${encodeURIComponent(courseId)}/${module}/${chapter}`, {
    });
    if (!response.ok) throw new Error(`Failed to fetch chapter progress: ${response.statusText}`);
    const data = await response.json();
    return data.data?.progress || null;
  }

  async getCourseProgress(courseId: string): Promise<Record<string, LearningBoardProgress>> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/board-progress/${encodeURIComponent(courseId)}`, {
    });
    if (!response.ok) throw new Error(`Failed to fetch course progress: ${response.statusText}`);
    const data = await response.json();
    return Object.fromEntries(
      (data.data?.progress || []).map((progress: LearningBoardProgress) => [
        `${progress.module}-${progress.chapter}`,
        progress,
      ]),
    );
  }

  async updateProgress(
    courseId: string,
    module: number,
    chapter: number,
    update: Partial<Pick<LearningBoardProgress, 'lessonId' | 'explicitComplete' | 'watched' | 'practicalsComplete' | 'assessmentPassed' | 'score' | 'studySeconds' | 'notes'>>,
  ): Promise<{ progress: LearningBoardProgress; completed: boolean }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/board-progress/${encodeURIComponent(courseId)}/${module}/${chapter}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    if (!response.ok) throw new Error(`Failed to update chapter progress: ${response.statusText}`);
    const data = await response.json();
    return data.data;
  }

  async evaluateAssessmentAnswer(
    courseId: string,
    module: number,
    chapter: number,
    questionId: number,
    studentAnswer: string,
  ): Promise<AssessmentAnswerEvaluation> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/assessment/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, module, chapter, questionId, studentAnswer }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || `Failed to evaluate assessment answer: ${response.statusText}`);
    }
    return data.data;
  }

  /**
   * Record a learner practical run or submission attempt
   */
  async recordPracticalAttempt(
    practicalId: string,
    files: Record<string, string>,
    status: "started" | "in_progress" | "failed" | "submitted",
    output: string
  ): Promise<{ id: string; status: string }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-attempts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ practicalId, files, status, output }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Failed to record practical attempt");
    }
    return data.data;
  }

  /** Load the learner's persistent workspace (files + shell cwd) for a practical. */
  async getPracticalWorkspace(practicalId: string): Promise<{ files: Record<string, string>; cwd: string; updatedAt: string } | null> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-workspace/${encodeURIComponent(practicalId)}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) return null;
    return data.data || null;
  }

  /** Autosave the workspace files (one upserted row, not one row per save). */
  async savePracticalWorkspace(practicalId: string, files: Record<string, string>): Promise<void> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-workspace/${encodeURIComponent(practicalId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files }),
    });
    if (!response.ok) throw new Error("Failed to save workspace");
  }

  /** Run the active file or a shell command in the learner's workspace on the isolated runner. */
  async execPracticalWorkspace(
    practicalId: string,
    request: { files: Record<string, string>; action: 'run' | 'command'; activeFile: string; command?: string },
  ): Promise<{
    ok: boolean; stdout: string; stderr: string; exitCode: number; executedCommand: string; cwd: string;
    changedFiles: Record<string, string>; deletedFiles: string[];
  }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-workspace/${encodeURIComponent(practicalId)}/exec`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || `Execution failed (${response.status})`);
    }
    return data.data;
  }

  async executeNativePractical(
    files: Record<string, string>,
    activeFilePath: string,
    language: string,
    stdin = '',
    enableSanitizers = false,
    compileProbes: Array<{ id: string; source: string; expectCompileSuccess: boolean; expectedDiagnostic?: string }> = [],
  ): Promise<{
    ok: boolean;
    stdout?: string;
    stderr?: string;
    phase?: string;
    exitCode?: number | null;
    compilerUnavailable?: boolean;
    sanitizers?: string[];
    artifacts?: Record<string, string>;
    compileProbes?: Array<{ id: string; passed: boolean; message: string }>;
    error?: string;
  }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files, activeFilePath, language, stdin, enableSanitizers, compileProbes }),
    });
    const data = await response.json().catch(() => ({}));
    if (data.data && typeof data.data === "object" && typeof data.data.ok === "boolean") {
      return data.data;
    }
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Native practical execution failed');
    }
    throw new Error('Native practical execution returned an invalid response.');
  }

  async gradePractical(
    practicalId: string,
    courseId: string,
    module: number,
    chapter: number,
    files: Record<string, string>,
    activeFilePath: string,
    taskId?: string,
    stdin = '',
  ): Promise<PracticalGradeResult> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ practicalId, courseId, module, chapter, files, activeFilePath, taskId, stdin }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Failed to grade the practical on the server.');
    }
    return data.data;
  }

  async gradeCloudPractical(
    practicalId: string,
    courseId: string,
    module: number,
    chapter: number,
    evidence: Array<{ command: string; output: string }>,
  ): Promise<{
    passed: boolean;
    score: number;
    checks: Array<{ checkId: string; taskId?: string; passed: boolean; message: string }>;
    taskResults: Array<{ taskId: string; passed: boolean }>;
  }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ practicalId, courseId, module, chapter, evidence }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Failed to grade the cloud practical on the server.');
    }
    return data.data;
  }

  async gradePracticalAnswer(
    practicalId: string,
    courseId: string,
    module: number,
    chapter: number,
    taskId: string,
    answer: string,
  ): Promise<{ passed: boolean; message: string }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ practicalId, courseId, module, chapter, taskId, answer }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Failed to grade the practical answer on the server.');
    }
    return data.data;
  }

  /**
   * Update progress for a practical task/milestone
   */
  async updatePracticalTaskProgress(
    practicalId: string,
    taskId: string,
    status: "not_started" | "in_progress" | "completed" = "in_progress"
  ): Promise<{ practicalId: string; taskId: string; status: string }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-task-progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ practicalId, taskId, status }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Failed to update practical task progress");
    }
    return data.data;
  }

  /**
   * Retrieve learner's attempts and task completions for a practical
   */
  async getPracticalProgress(practicalId: string): Promise<{ attempts: any[]; taskProgress: any[] }> {
    const response = await fetchWithReadCache(`${API_ROOT}/learning/practical-progress/${encodeURIComponent(practicalId)}`, {
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return { attempts: [], taskProgress: [] };
    }
    return data.data;
  }

  /**
   * Get a specific screen from a chapter
   */
  async getScreen(courseId: string, module: number, chapter: number, screen: number): Promise<LearningBoardScreen> {
    const response = await fetchWithReadCache(`${API_BASE}/boards/${courseId}/${module}/${chapter}/${screen}`);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `Failed to fetch screen: ${response.statusText}`);
      Object.assign(error, {status: response.status, data});
      throw error;
    }
    if (!data.success) {
      const error = new Error(data.error || 'Failed to fetch screen');
      Object.assign(error, {data});
      throw error;
    }
    return data.data;
  }
}

export const learningBoardsApi = new LearningBoardsApiService();
