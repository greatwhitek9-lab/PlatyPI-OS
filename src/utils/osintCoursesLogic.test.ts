import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudyGuideExportText,
  calculateIpv4CidrInfo,
  CERT_PRACTICE_QUESTIONS,
  computeCourseProgress,
  gradeCertificationQuiz,
  OSINT_CERTIFICATION_COURSES,
  OSINT_INFO_BLOG_POSTS,
  selectLabCommandForDistro,
} from './osintCoursesLogic.ts';

describe('osintCoursesLogic', () => {
  it('defines 5 complete official certification courses whose domain weights sum strictly to 100%', () => {
    assert.equal(OSINT_CERTIFICATION_COURSES.length, 5);
    for (const course of OSINT_CERTIFICATION_COURSES) {
      const totalWeight = course.domains.reduce((sum, d) => sum + d.weightPct, 0);
      assert.equal(
        totalWeight,
        100,
        `${course.examCode} domain weights must sum to 100%, got ${totalWeight}%`
      );
      assert.ok(course.modules.length >= 1, `${course.examCode} must have at least 1 module`);
      for (const mod of course.modules) {
        assert.ok(mod.objectives.length >= 2);
        assert.ok(mod.sections.length >= 1);
        assert.ok(mod.cliLab.bashCommand.length > 0);
        assert.ok(mod.cliLab.macosCommand.length > 0);
        assert.ok(mod.cliLab.powershellCommand.length > 0);
      }
      const trackQuestions = CERT_PRACTICE_QUESTIONS.filter((q) => q.trackId === course.id);
      assert.ok(trackQuestions.length >= 2, `${course.examCode} must include practice questions`);
    }
    assert.ok(OSINT_INFO_BLOG_POSTS.length >= 5);
  });

  it('computes module completion progress and exports shell-matched study guides cleanly', () => {
    const secPlus = OSINT_CERTIFICATION_COURSES[0];
    const progress = computeCourseProgress(secPlus, [secPlus.modules[0].id]);
    assert.equal(progress.completedCount, 1);
    assert.equal(progress.totalCount, secPlus.modules.length);
    assert.equal(progress.percent, Math.round((1 / secPlus.modules.length) * 100));

    const winLab = selectLabCommandForDistro(secPlus.modules[0].cliLab, 'windows');
    assert.equal(winLab.shellLabel, 'Windows PowerShell');
    assert.ok(winLab.command.includes('Test-NetConnection'));

    const macLab = selectLabCommandForDistro(secPlus.modules[0].cliLab, 'macos');
    assert.equal(macLab.shellLabel, 'macOS Zsh / Bash');
    assert.ok(macLab.command.includes('shasum'));

    const md = buildStudyGuideExportText(secPlus, [secPlus.modules[0].id], 'kali');
    assert.ok(md.includes('SY0-701'));
    assert.ok(md.includes('[COMPLETED]'));
    assert.ok(md.includes('Domain 1.0'));
  });

  it('grades certification practice exams and calculates per-domain accuracy breakdown', () => {
    const secQs = CERT_PRACTICE_QUESTIONS.filter((q) => q.trackId === 'security-plus');
    const allRight: Record<string, number> = {};
    for (const q of secQs) allRight[q.id] = q.correctIndex;
    const passRes = gradeCertificationQuiz(secQs, allRight);
    assert.equal(passRes.correctCount, secQs.length);
    assert.equal(passRes.percentScore, 100);
    assert.equal(passRes.passed, true);
    assert.ok(passRes.domainStats.length >= 2);

    const partialAnswers: Record<string, number> = {
      [secQs[0].id]: secQs[0].correctIndex,
      [secQs[1].id]: (secQs[1].correctIndex + 1) % 4,
    };
    const partialRes = gradeCertificationQuiz(secQs, partialAnswers);
    assert.equal(partialRes.answeredCount, 2);
    assert.equal(partialRes.correctCount, 1);
    assert.equal(partialRes.passed, false);
  });

  it('calculates IPv4 CIDR network, broadcast, usable hosts, /31 RFC 3021, /32 host, and rejects invalid inputs', () => {
    const c27 = calculateIpv4CidrInfo('192.168.40.15/27');
    assert.equal(c27.ok, true);
    if (c27.ok) {
      assert.equal(c27.networkAddress, '192.168.40.0');
      assert.equal(c27.broadcastAddress, '192.168.40.31');
      assert.equal(c27.firstUsableHost, '192.168.40.1');
      assert.equal(c27.lastUsableHost, '192.168.40.30');
      assert.equal(c27.subnetMask, '255.255.255.224');
      assert.equal(c27.wildcardMask, '0.0.0.31');
      assert.equal(c27.usableHosts, 30);
      assert.equal(c27.isPrivate, true);
    }

    const c31 = calculateIpv4CidrInfo('10.1.1.1/31');
    assert.equal(c31.ok, true);
    if (c31.ok) {
      assert.equal(c31.usableHosts, 2);
      assert.equal(c31.networkAddress, '10.1.1.0');
      assert.equal(c31.broadcastAddress, '10.1.1.1');
    }

    const c32 = calculateIpv4CidrInfo('1.1.1.1/32');
    assert.equal(c32.ok, true);
    if (c32.ok) {
      assert.equal(c32.usableHosts, 1);
      assert.equal(c32.isPrivate, false);
    }

    const bad = calculateIpv4CidrInfo('999.0.0.1/24');
    assert.equal(bad.ok, false);
    const badPrefix = calculateIpv4CidrInfo('192.168.1.1/35');
    assert.equal(badPrefix.ok, false);
  });
});
