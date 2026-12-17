import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Newspaper,
  RotateCcw,
  Send,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type { TargetOsDistro } from '../utils/osintEngineLogic';
import {
  buildStudyGuideExportText,
  calculateIpv4CidrInfo,
  CERT_PRACTICE_QUESTIONS,
  type CertTrackId,
  computeCourseProgress,
  gradeCertificationQuiz,
  OSINT_CERTIFICATION_COURSES,
  OSINT_INFO_BLOG_POSTS,
  type OsintInfoBlogPost,
  selectLabCommandForDistro,
} from '../utils/osintCoursesLogic';
import { downloadTextFile } from '../utils/browserDownload';

export type OsintAcademySection = 'courses' | 'blogs' | 'exam';

interface OsintAcademyPanelProps {
  initialSection?: OsintAcademySection;
  selectedDistro: TargetOsDistro;
  onEarnTrainingXp?: (rewardKey: string, amount: number, reason: string) => void;
  onDispatchToStudio?: (promptText: string) => void;
}

const ACADEMY_STORAGE_KEY = 'platypi_osint_academy_progress_v1';

interface StoredAcademyProgress {
  completedModules: string[];
  bestExamScores: Partial<Record<CertTrackId | 'all', number>>;
}

function loadAcademyProgress(): StoredAcademyProgress {
  try {
    const raw = window.localStorage.getItem(ACADEMY_STORAGE_KEY);
    if (!raw) return { completedModules: [], bestExamScores: {} };
    const parsed = JSON.parse(raw) as Partial<StoredAcademyProgress>;
    return {
      completedModules: Array.isArray(parsed.completedModules)
        ? parsed.completedModules.filter((x): x is string => typeof x === 'string')
        : [],
      bestExamScores:
        parsed.bestExamScores && typeof parsed.bestExamScores === 'object'
          ? parsed.bestExamScores
          : {},
    };
  } catch {
    return { completedModules: [], bestExamScores: {} };
  }
}

const BLOG_CATEGORIES: Array<OsintInfoBlogPost['category'] | 'All'> = [
  'All',
  'Passive Recon',
  'Infrastructure & DNS',
  'Metadata & OPSEC',
  'Exam Strategy',
  'Wireless & RF',
];

const CIDR_PRESETS = [
  '192.168.40.15/27',
  '10.20.14.88/22',
  '172.16.8.5/30',
  '192.168.100.1/26',
  '10.1.1.1/31',
];

export const OsintAcademyPanel: React.FC<OsintAcademyPanelProps> = ({
  initialSection = 'courses',
  selectedDistro,
  onEarnTrainingXp,
  onDispatchToStudio,
}) => {
  const [section, setSection] = useState<OsintAcademySection>(initialSection);
  const [progress, setProgress] = useState<StoredAcademyProgress>(() => loadAcademyProgress());
  const [exportNotice, setExportNotice] = useState('');

  // Course viewer state
  const [selectedTrackId, setSelectedTrackId] = useState<CertTrackId>('security-plus');
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    OSINT_CERTIFICATION_COURSES[0].modules[0].id
  );
  const [copiedSnippetKey, setCopiedSnippetKey] = useState('');

  // Blog reader state
  const [blogCategory, setBlogCategory] = useState<OsintInfoBlogPost['category'] | 'All'>('All');
  const [selectedBlogId, setSelectedBlogId] = useState<string>(OSINT_INFO_BLOG_POSTS[0].id);

  // Exam simulator & CIDR state
  const [examFilter, setExamFilter] = useState<CertTrackId | 'all'>('security-plus');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [cidrInput, setCidrInput] = useState('192.168.40.15/27');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACADEMY_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage limits in private mode
    }
  }, [progress]);

  const activeCourse = useMemo(
    () =>
      OSINT_CERTIFICATION_COURSES.find((c) => c.id === selectedTrackId) ??
      OSINT_CERTIFICATION_COURSES[0],
    [selectedTrackId]
  );

  const activeModule = useMemo(
    () =>
      activeCourse.modules.find((m) => m.id === selectedModuleId) ?? activeCourse.modules[0],
    [activeCourse, selectedModuleId]
  );

  const activeProgress = useMemo(
    () => computeCourseProgress(activeCourse, progress.completedModules),
    [activeCourse, progress.completedModules]
  );

  const totalModulesAcrossTracks = useMemo(
    () => OSINT_CERTIFICATION_COURSES.reduce((sum, c) => sum + c.modules.length, 0),
    []
  );

  const filteredBlogs = useMemo(
    () =>
      blogCategory === 'All'
        ? OSINT_INFO_BLOG_POSTS
        : OSINT_INFO_BLOG_POSTS.filter((b) => b.category === blogCategory),
    [blogCategory]
  );

  const activeBlog = useMemo(
    () =>
      filteredBlogs.find((b) => b.id === selectedBlogId) ??
      filteredBlogs[0] ??
      OSINT_INFO_BLOG_POSTS[0],
    [filteredBlogs, selectedBlogId]
  );

  const activeQuestions = useMemo(
    () =>
      examFilter === 'all'
        ? CERT_PRACTICE_QUESTIONS
        : CERT_PRACTICE_QUESTIONS.filter((q) => q.trackId === examFilter),
    [examFilter]
  );

  const quizGrade = useMemo(
    () => gradeCertificationQuiz(activeQuestions, quizAnswers),
    [activeQuestions, quizAnswers]
  );

  const cidrResult = useMemo(() => calculateIpv4CidrInfo(cidrInput), [cidrInput]);

  const handleSelectCourse = (trackId: CertTrackId) => {
    setSelectedTrackId(trackId);
    const nextCourse = OSINT_CERTIFICATION_COURSES.find((c) => c.id === trackId);
    if (nextCourse && nextCourse.modules.length > 0) {
      setSelectedModuleId(nextCourse.modules[0].id);
    }
  };

  const handleToggleModuleComplete = (moduleId: string, moduleTitle: string) => {
    const alreadyDone = progress.completedModules.includes(moduleId);
    setProgress((prev) => {
      const next = alreadyDone
        ? prev.completedModules.filter((id) => id !== moduleId)
        : [...prev.completedModules, moduleId];
      return { ...prev, completedModules: next };
    });
    if (!alreadyDone) {
      onEarnTrainingXp?.(`osint:course:${moduleId}`, 22, `Completed ${moduleTitle}`);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSnippetKey(key);
      window.setTimeout(() => setCopiedSnippetKey(''), 1800);
    } catch {
      setCopiedSnippetKey('');
    }
  };

  const handleExportStudyGuide = () => {
    const content = buildStudyGuideExportText(
      activeCourse,
      progress.completedModules,
      selectedDistro
    );
    const filename = `platypi-${activeCourse.examCode.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-study-guide.md`;
    const res = downloadTextFile(content, filename, 'text/markdown;charset=utf-8');
    setExportNotice(`Exported study guide: ${res.filename} (${res.bytes} bytes)`);
  };

  const handleExportBlogMarkdown = (blog: OsintInfoBlogPost) => {
    const lines = [
      `# ${blog.title}`,
      `${blog.subtitle}`,
      `Category: ${blog.category} | Cert Alignment: ${blog.certAlignment} | ${blog.readMinutes} min read`,
      '',
      `> TL;DR: ${blog.tldr}`,
      '',
      ...blog.sections.flatMap((s) => [
        `## ${s.heading}`,
        ...s.paragraphs,
        ...(s.commandSnippet ? ['```bash', s.commandSnippet, '```'] : []),
        `Key Takeaway: ${s.keyTakeaway}`,
        '',
      ]),
    ].join('\n');
    const filename = `platypi-${blog.id}.md`;
    const res = downloadTextFile(lines, filename, 'text/markdown;charset=utf-8');
    setExportNotice(`Saved briefing: ${res.filename} (${res.bytes} bytes)`);
  };

  const handleSubmitExam = () => {
    setQuizSubmitted(true);
    setProgress((prev) => {
      const prevBest = prev.bestExamScores[examFilter] ?? 0;
      return {
        ...prev,
        bestExamScores: {
          ...prev.bestExamScores,
          [examFilter]: Math.max(prevBest, quizGrade.percentScore),
        },
      };
    });
    if (quizGrade.passed) {
      onEarnTrainingXp?.(
        `osint:exam:${examFilter}`,
        35,
        `Passed ${examFilter} certification practice exam (${quizGrade.percentScore}%)`
      );
    }
  };

  const handleExportExamReport = () => {
    const report = [
      `PlatyPi OSINT & Certification Practice Exam Report`,
      `Track Filter: ${examFilter} | Score: ${quizGrade.correctCount}/${quizGrade.total} (${quizGrade.percentScore}%) | Status: ${quizGrade.passed ? 'PASS (>= 78%)' : 'NEEDS REVIEW (< 78%)'}`,
      '',
      'Domain Breakdown:',
      ...quizGrade.domainStats.map(
        (d) => `- Domain ${d.domainCode}: ${d.correct}/${d.total} (${d.percent}%)`
      ),
      '',
      'Question Review:',
      ...activeQuestions.map((q, idx) => {
        const chosen = quizAnswers[q.id];
        const status = chosen === q.correctIndex ? 'CORRECT' : 'INCORRECT / SKIPPED';
        return [
          `${idx + 1}. [${status}] (Domain ${q.domainCode}) ${q.prompt}`,
          `   Correct Answer: ${q.options[q.correctIndex]}`,
          `   Rationale: ${q.rationale}`,
          `   Exam Tip: ${q.examTip}`,
          '',
        ].join('\n');
      }),
    ].join('\n');
    const filename = `platypi-cert-exam-${examFilter}.txt`;
    const res = downloadTextFile(report, filename, 'text/plain;charset=utf-8');
    setExportNotice(`Saved exam scorecard: ${res.filename} (${res.bytes} bytes)`);
  };

  const activeCli = selectLabCommandForDistro(activeModule.cliLab, selectedDistro);

  return (
    <div data-testid="osint-academy-panel" className="space-y-6">
      {/* Academy Overview & Section Bar */}
      <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9FB0C3]">
              <span className="font-mono text-[#14B8A6] font-semibold">
                CompTIA SY0-701 · N10-009 · CS0-003 · GIAC GOSI · PT0-003
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {progress.completedModules.length}/{totalModulesAcrossTracks} modules mastered
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {OSINT_INFO_BLOG_POSTS.length} field info blogs
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] text-balance">
              Operator OSINT Academy &amp; Official Tech Certification Prep
            </h2>
            <p className="text-xs text-[#9FB0C3] max-w-3xl leading-relaxed">
              Structured exam blueprints, domain weightings, port/protocol cheat sheets, IPv4 CIDR subnetting calculator, longform field info blogs, and PBQ scenario drills designed to get operators certification-ready offline or in the field.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-[#0B0F14] border border-[#24303D] p-1 rounded-xl shrink-0">
            <button
              type="button"
              data-testid="academy-subtab-courses"
              onClick={() => setSection('courses')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === 'courses'
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              Cert Courses ({OSINT_CERTIFICATION_COURSES.length})
            </button>
            <button
              type="button"
              data-testid="academy-subtab-blogs"
              onClick={() => setSection('blogs')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === 'blogs'
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
              Info Blogs ({OSINT_INFO_BLOG_POSTS.length})
            </button>
            <button
              type="button"
              data-testid="academy-subtab-exam"
              onClick={() => setSection('exam')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === 'exam'
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Mock Exam &amp; CIDR Lab
            </button>
          </div>
        </div>

        {exportNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-[#0B1C1B] border border-[#14B8A6]/45 text-xs text-[#CCFBF1]"
          >
            <span className="font-mono">{exportNotice}</span>
            <button
              type="button"
              onClick={() => setExportNotice('')}
              className="text-[#5EEAD4] hover:text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* SECTION 1: STRUCTURED CERTIFICATION COURSES */}
      {section === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Zone: Certification Track & Syllabus Navigation */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Certification Tracks
                </h3>
                <span className="text-[11px] font-mono text-[#8A9DB2] tabular-nums">
                  {OSINT_CERTIFICATION_COURSES.length} tracks
                </span>
              </div>

              <div className="space-y-2">
                {OSINT_CERTIFICATION_COURSES.map((course) => {
                  const isSelected = course.id === activeCourse.id;
                  const courseProg = computeCourseProgress(course, progress.completedModules);
                  const bestExam = progress.bestExamScores[course.id];
                  return (
                    <button
                      key={course.id}
                      type="button"
                      data-testid={`course-track-${course.id}`}
                      onClick={() => handleSelectCourse(course.id)}
                      className={`w-full text-left rounded-lg p-3 border transition-colors ${
                        isSelected
                          ? 'bg-[#0F2422] border-[#14B8A6]'
                          : 'bg-[#0B0F14] border-[#222D3A] hover:border-[#334155]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-display font-bold text-[#F8FAFC]">
                          {course.shortTitle}
                        </span>
                        <span className="font-mono text-[11px] text-[#5EEAD4] tabular-nums">
                          {courseProg.completedCount}/{courseProg.totalCount}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#8A9DB2] mt-1 tabular-nums">
                        <span>{course.provider}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.durationMinutes} min</span>
                        {typeof bestExam === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#4ADE80]">Best {bestExam}%</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Exam Blueprint Weights */}
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  {activeCourse.examCode} Official Domain Weights
                </h3>
                <p className="text-[11px] text-[#8A9DB2]">
                  Passing: {activeCourse.passingScore} · {activeCourse.questionCount}
                </p>
              </div>
              <div className="space-y-2">
                {activeCourse.domains.map((dom) => (
                  <div key={dom.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#CBD5E1] truncate">
                        {dom.code} {dom.title}
                      </span>
                      <span className="font-mono text-[#5EEAD4] tabular-nums shrink-0">
                        {dom.weightPct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#0B0F14] overflow-hidden">
                      <div
                        className="h-full bg-[#14B8A6]"
                        style={{ width: `${dom.weightPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Chapters for Active Track */}
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#F8FAFC]">
                Course Chapters ({activeProgress.percent}% complete)
              </h3>
              <div className="space-y-1.5">
                {activeCourse.modules.map((mod) => {
                  const isCurrent = mod.id === activeModule.id;
                  const isDone = progress.completedModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setSelectedModuleId(mod.id)}
                      className={`w-full text-left rounded-lg px-3 py-2.5 border text-xs transition-colors flex items-start justify-between gap-2 ${
                        isCurrent
                          ? 'bg-[#17202B] border-[#E65C2E] text-[#F8FAFC]'
                          : 'bg-[#0B0F14] border-[#222D3A] text-[#CBD5E1] hover:border-[#334155]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold leading-snug">{mod.title}</div>
                        <div className="text-[11px] text-[#8A9DB2] tabular-nums">
                          Domain {mod.domainCode} · {mod.estimatedMinutes} min
                        </div>
                      </div>
                      {isDone && (
                        <CheckCircle2
                          className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5"
                          aria-label="Module completed"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Zone: Full Chapter Reader & Hands-on CLI Lab */}
          <article className="lg:col-span-8 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-6">
            <header className="border-b border-[#222D3A] pb-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A9DB2] font-mono tabular-nums">
                  <span className="text-[#E65C2E] font-semibold">
                    {activeCourse.provider} {activeCourse.examCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Domain {activeModule.domainCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeModule.estimatedMinutes} min study</span>
                  <span aria-hidden="true">·</span>
                  <span>Renewal: {activeCourse.renewalCycle}</span>
                </div>

                <button
                  type="button"
                  data-testid="export-study-guide-btn"
                  onClick={handleExportStudyGuide}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                  Export Study Guide (.md)
                </button>
              </div>

              <h3 className="text-xl font-display font-bold text-[#F8FAFC] text-balance">
                {activeModule.title}
              </h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{activeModule.summary}</p>
            </header>

            {/* Objectives */}
            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-[#5EEAD4]">
                Official Exam Objectives Covered
              </h4>
              <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-5">
                {activeModule.objectives.map((obj) => (
                  <li key={obj} className="leading-relaxed">
                    {obj}
                  </li>
                ))}
              </ul>
            </section>

            {/* Core Concept Sections */}
            <div className="space-y-5 divide-y divide-[#1E293B]">
              {activeModule.sections.map((sec) => (
                <section key={sec.heading} className="pt-4 first:pt-0 space-y-2.5">
                  <h4 className="text-sm font-display font-semibold text-[#F8FAFC]">
                    {sec.heading}
                  </h4>
                  {sec.body.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className="text-[13px] text-[#CBD5E1] leading-relaxed max-w-[75ch]"
                    >
                      {paragraph}
                    </p>
                  ))}
                </section>
              ))}
            </div>

            {/* Structured Cheat Sheet / Reference Table */}
            {activeModule.referenceTable && (
              <section className="space-y-2.5">
                <h4 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  {activeModule.referenceTable.title}
                </h4>
                <div className="overflow-x-auto border border-[#222D3A] rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0B0F14] text-[#9FB0C3] border-b border-[#222D3A]">
                      <tr>
                        {activeModule.referenceTable.headers.map((h) => (
                          <th key={h} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B] bg-[#090D12]">
                      {activeModule.referenceTable.rows.map((row) => (
                        <tr key={row.col1}>
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-[#5EEAD4] tabular-nums whitespace-nowrap">
                            {row.col1}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#F8FAFC]">{row.col2}</td>
                          <td className="px-3.5 py-2.5 text-[#CBD5E1]">{row.col3}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Shell-Matched CLI Lab */}
            <section className="bg-[#090C10] border border-[#222D3A] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-[#E65C2E]" aria-hidden="true" />
                    Hands-On Lab: {activeModule.cliLab.title}
                  </h4>
                  <p className="text-[11px] font-mono text-[#14B8A6]">
                    Target Shell: {activeCli.shellLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyText('module-lab', activeCli.command)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] whitespace-nowrap shrink-0"
                  >
                    {copiedSnippetKey === 'module-lab' ? (
                      <>
                        <Check className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-[#9FB0C3]" aria-hidden="true" />
                        Copy Lab Cmd
                      </>
                    )}
                  </button>

                  {onDispatchToStudio && (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatchToStudio(
                          `CERT LAB (${activeCourse.examCode} / ${activeCli.shellLabel}): ${activeModule.cliLab.title}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      Open in Studio
                    </button>
                  )}
                </div>
              </div>

              <pre className="p-3 rounded bg-[#05070A] border border-[#1E293B] font-mono text-[11px] text-[#E2E8F0] whitespace-pre-wrap break-words leading-relaxed">
                <code>{activeCli.command}</code>
              </pre>
              <p className="text-[11px] text-[#9FB0C3]">
                <strong className="text-[#EDF2F7]">Expected Output:</strong>{' '}
                {activeModule.cliLab.expectedObservation}
              </p>
            </section>

            {/* Exam Trap Warning (hairline border, zero left-stripe cliché) */}
            <section className="rounded-lg border border-[#F59E0B]/40 bg-[#1B150A] p-4 flex items-start gap-3 text-xs">
              <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[#FDE68A] leading-relaxed">{activeModule.examTrapWarning}</p>
            </section>

            {/* Mastery Checklist & Completion Action */}
            <footer className="border-t border-[#222D3A] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#F8FAFC]">Operator Mastery Check</p>
                <ul className="space-y-1 text-[11px] text-[#9FB0C3] list-disc pl-4">
                  {activeModule.masteryChecklist.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setExamFilter(activeCourse.id);
                    setQuizAnswers({});
                    setQuizSubmitted(false);
                    setSection('exam');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
                >
                  <Award className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  Take {activeCourse.examCode} Quiz
                </button>

                <button
                  type="button"
                  data-testid="mark-module-complete-btn"
                  onClick={() => handleToggleModuleComplete(activeModule.id, activeModule.title)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    progress.completedModules.includes(activeModule.id)
                      ? 'bg-[#0F2922] border border-[#14B8A6] text-[#5EEAD4]'
                      : 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#052E2B]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {progress.completedModules.includes(activeModule.id)
                    ? 'Module Completed'
                    : 'Mark Completed (+22 XP)'}
                </button>
              </div>
            </footer>
          </article>
        </div>
      )}

      {/* SECTION 2: FIELD INFO BLOGS & TECHNICAL ESSAYS */}
      {section === 'blogs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#11161D] border border-[#24303D] p-2 rounded-xl">
            {BLOG_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setBlogCategory(cat);
                  const firstMatch =
                    cat === 'All'
                      ? OSINT_INFO_BLOG_POSTS[0]
                      : OSINT_INFO_BLOG_POSTS.find((b) => b.category === cat);
                  if (firstMatch) setSelectedBlogId(firstMatch.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  blogCategory === cat
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#9FB0C3] hover:text-white hover:bg-[#17202B]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Blog Index List */}
            <div className="lg:col-span-4 space-y-2.5">
              {filteredBlogs.map((blog) => {
                const isSelected = blog.id === activeBlog.id;
                return (
                  <button
                    key={blog.id}
                    type="button"
                    data-testid={`osint-blog-card-${blog.id}`}
                    onClick={() => setSelectedBlogId(blog.id)}
                    className={`w-full text-left rounded-xl p-4 border transition-colors space-y-1.5 ${
                      isSelected
                        ? 'bg-[#0F2422] border-[#14B8A6]'
                        : 'bg-[#11161D] border-[#24303D] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-[#8A9DB2] tabular-nums">
                      <span className="text-[#E65C2E] font-medium">{blog.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{blog.readMinutes} min read</span>
                    </div>
                    <h3 className="text-sm font-display font-bold text-[#F8FAFC] leading-snug">
                      {blog.title}
                    </h3>
                    <p className="text-xs text-[#9FB0C3] leading-relaxed line-clamp-2">
                      {blog.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Essay Reader */}
            <article
              data-testid="osint-blog-reader"
              className="lg:col-span-8 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5"
            >
              <header className="border-b border-[#222D3A] pb-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A9DB2] tabular-nums">
                    <span className="font-mono text-[#14B8A6] font-semibold">
                      {activeBlog.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeBlog.readMinutes} min read</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeBlog.certAlignment}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportBlogMarkdown(activeBlog)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#EDF2F7] whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    Save Article (.md)
                  </button>
                </div>

                <h3 className="text-xl font-display font-bold text-[#F8FAFC] text-balance">
                  {activeBlog.title}
                </h3>
                <p className="text-sm text-[#9FB0C3]">{activeBlog.subtitle}</p>
              </header>

              <div className="rounded-lg bg-[#0B1C1B]/65 border border-[#14B8A6]/35 p-4 space-y-1">
                <p className="text-[11px] font-mono font-semibold text-[#5EEAD4]">
                  Operator Executive Summary
                </p>
                <p className="text-xs text-[#E2E8F0] leading-relaxed">{activeBlog.tldr}</p>
              </div>

              <div className="space-y-6 divide-y divide-[#1E293B]">
                {activeBlog.sections.map((sec) => (
                  <section key={sec.heading} className="pt-5 first:pt-0 space-y-3">
                    <h4 className="text-base font-display font-semibold text-[#F8FAFC]">
                      {sec.heading}
                    </h4>
                    {sec.paragraphs.map((p, idx) => (
                      <p
                        key={idx}
                        className="text-[13.5px] text-[#CBD5E1] leading-relaxed max-w-[75ch]"
                      >
                        {p}
                      </p>
                    ))}
                    {sec.commandSnippet && (
                      <div className="bg-[#090C10] border border-[#222D3A] rounded-lg p-3 flex items-center justify-between gap-3">
                        <code className="font-mono text-[11px] text-[#5EEAD4] break-all">
                          {sec.commandSnippet}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(sec.heading, sec.commandSnippet!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] whitespace-nowrap shrink-0"
                        >
                          {copiedSnippetKey === sec.heading ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    <p className="text-xs text-[#5EEAD4] font-medium">
                      Key Takeaway: {sec.keyTakeaway}
                    </p>
                  </section>
                ))}
              </div>
            </article>
          </div>
        </div>
      )}

      {/* SECTION 3: INTERACTIVE CERTIFICATION MOCK EXAM + IPV4 CIDR LAB */}
      {section === 'exam' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Practice Certification Simulator */}
          <div className="lg:col-span-7 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222D3A] pb-4">
              <div>
                <h3 className="text-base font-display font-bold text-[#F8FAFC] inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
                  Certification Practice Exam &amp; PBQ Drills
                </h3>
                <p className="text-xs text-[#9FB0C3] mt-0.5 tabular-nums">
                  {activeQuestions.length} scenario &amp; multiple-choice questions · Passing benchmark 78%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter certification exam track"
                  value={examFilter}
                  onChange={(e) => {
                    setExamFilter(e.target.value as CertTrackId | 'all');
                    setQuizAnswers({});
                    setQuizSubmitted(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#090D12] border border-[#334155] text-xs text-[#F8FAFC]"
                >
                  <option value="all">All Certifications Mixed ({CERT_PRACTICE_QUESTIONS.length})</option>
                  {OSINT_CERTIFICATION_COURSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortTitle}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setQuizAnswers({});
                    setQuizSubmitted(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            {quizSubmitted && (
              <div
                data-testid="exam-score-summary"
                className={`rounded-xl border p-4 space-y-3 ${
                  quizGrade.passed
                    ? 'border-[#14B8A6]/60 bg-[#0B1F1D]'
                    : 'border-[#F59E0B]/50 bg-[#1B150A]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-xs font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {quizGrade.passed ? 'PASS READY' : 'REVIEW NEEDED'} · {quizGrade.correctCount}/
                      {quizGrade.total} Correct ({quizGrade.percentScore}%)
                    </p>
                    <p className="text-xs text-[#CBD5E1]">
                      {quizGrade.passed
                        ? 'Strong performance above the 78% benchmark — review domain rationales below to lock in edge cases.'
                        : 'Target weak domains listed below, re-read the corresponding course modules, and retake until >= 78%.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportExamReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161E28] hover:bg-[#1E2A38] border border-[#334155] text-[#EDF2F7] whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    Save Scorecard
                  </button>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[#CBD5E1] tabular-nums pt-1 border-t border-white/10">
                  {quizGrade.domainStats.map((d) => (
                    <span key={d.domainCode}>
                      Domain {d.domainCode}: {d.correct}/{d.total} ({d.percent}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              {activeQuestions.map((q, idx) => {
                const chosen = quizAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#222D3A] bg-[#0B0F14] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A9DB2] font-mono tabular-nums">
                      <span>
                        Question {idx + 1} of {activeQuestions.length} · Domain {q.domainCode} ·{' '}
                        {q.questionType === 'pbq-scenario' ? 'PBQ Scenario' : 'Multiple Choice'}
                      </span>
                      {quizSubmitted && (
                        <span
                          className={
                            chosen === q.correctIndex ? 'text-[#4ADE80]' : 'text-[#F87171]'
                          }
                        >
                          {chosen === q.correctIndex ? 'CORRECT' : 'INCORRECT'}
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-[13px] text-[#F8FAFC] font-medium leading-relaxed">
                      {q.prompt}
                    </p>

                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = chosen === optIdx;
                        const isRightAnswer = optIdx === q.correctIndex;
                        let style =
                          'border-[#222D3A] bg-[#090D12] text-[#CBD5E1] hover:border-[#3B4B5E]';
                        if (quizSubmitted) {
                          if (isRightAnswer) {
                            style = 'border-[#14B8A6] bg-[#0C2623] text-[#CCFBF1]';
                          } else if (isPicked && !isRightAnswer) {
                            style = 'border-[#EF4444]/60 bg-[#2A1215] text-[#FCA5A5]';
                          }
                        } else if (isPicked) {
                          style = 'border-[#E65C2E] bg-[#24130E] text-white';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-start gap-2 ${style}`}
                          >
                            <span className="font-mono font-bold shrink-0">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {quizSubmitted && (
                      <div className="rounded-lg bg-[#090D12] border border-[#1E293B] p-3 space-y-1 text-[11px] text-[#CBD5E1]">
                        <p>
                          <strong className="text-[#5EEAD4]">Explanation:</strong> {q.rationale}
                        </p>
                        <p className="text-[#FDE68A]">
                          <strong>Exam Tip:</strong> {q.examTip}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!quizSubmitted && (
              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-xs text-[#8A9DB2] tabular-nums">
                  Answered {quizGrade.answeredCount} of {quizGrade.total}
                </span>
                <button
                  type="button"
                  data-testid="grade-cert-exam-btn"
                  onClick={handleSubmitExam}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#E65C2E] hover:bg-[#D14D20] text-white whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                  Grade Practice Exam
                </button>
              </div>
            )}
          </div>

          {/* Right 5 cols: Interactive IPv4 CIDR / Subnetting Lab */}
          <div className="lg:col-span-5 bg-[#11161D] border border-[#24303D] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-display font-bold text-[#F8FAFC] inline-flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                Interactive IPv4 CIDR &amp; Subnetting Lab
              </h3>
              <p className="text-xs text-[#9FB0C3]">
                Practice Network+ (N10-009) &amp; Security+ VLSM calculations instantaneously.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="platypi-cidr-input" className="text-xs text-[#CBD5E1] font-medium block">
                IPv4 / Prefix Input
              </label>
              <input
                id="platypi-cidr-input"
                type="text"
                value={cidrInput}
                onChange={(e) => setCidrInput(e.target.value)}
                placeholder="192.168.40.15/27"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D12] border border-[#2B394A] text-sm font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              />
              <div className="flex flex-wrap gap-1.5">
                {CIDR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCidrInput(preset)}
                    className="px-2.5 py-1 rounded text-[11px] font-mono bg-[#0B0F14] border border-[#222D3A] hover:border-[#14B8A6] text-[#CBD5E1] whitespace-nowrap shrink-0"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {cidrResult.ok === false ? (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#2A1215] border border-[#EF4444]/40 text-xs text-[#FCA5A5]"
              >
                {cidrResult.error}
              </div>
            ) : (
              <div
                data-testid="cidr-calc-results"
                className="border border-[#222D3A] rounded-lg overflow-hidden text-xs"
              >
                <div className="bg-[#0B0F14] px-3.5 py-2 border-b border-[#222D3A] flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#5EEAD4]">
                    /{cidrResult.cidrPrefix} Subnet Breakdown
                  </span>
                  <span className="text-[11px] text-[#8A9DB2]">{cidrResult.addressClassNote}</span>
                </div>
                <dl className="divide-y divide-[#1E293B] bg-[#090D12] font-mono tabular-nums">
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Network ID</dt>
                    <dd className="text-[#F8FAFC] font-semibold">{cidrResult.networkAddress}</dd>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Broadcast Address</dt>
                    <dd className="text-[#F8FAFC] font-semibold">{cidrResult.broadcastAddress}</dd>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Subnet Mask</dt>
                    <dd className="text-[#CBD5E1]">{cidrResult.subnetMask}</dd>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Wildcard (ACL) Mask</dt>
                    <dd className="text-[#CBD5E1]">{cidrResult.wildcardMask}</dd>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Usable Host Range</dt>
                    <dd className="text-[#5EEAD4]">
                      {cidrResult.firstUsableHost} — {cidrResult.lastUsableHost}
                    </dd>
                  </div>
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#8A9DB2]">Usable / Total IPs</dt>
                    <dd className="text-[#F8FAFC]">
                      {cidrResult.usableHosts.toLocaleString()} usable ({cidrResult.totalAddresses.toLocaleString()} total)
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
