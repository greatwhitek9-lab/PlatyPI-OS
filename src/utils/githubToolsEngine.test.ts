import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_GITHUB_TOOL_REPOS,
  advanceAgentToolMastery,
  buildAgentRepoImplementationScript,
  buildGithubToolSearchQuery,
  createEmptyGithubWorkspaceState,
  isRelevantSecurityToolRepo,
  mergeLiveAndCuratedGithubRepos,
  recommendGithubToolsForJob,
  searchCuratedGithubRepos,
} from './githubToolsEngine';
import type { SavedHardwareInventoryState } from './hardwareInventoryEngine';

test('searchCuratedGithubRepos filters by keyword and category', () => {
  const bleHits = searchCuratedGithubRepos('ble', 'ble');
  assert.ok(bleHits.some((r) => r.fullName === 'bettercap/bettercap'));
  assert.ok(bleHits.some((r) => r.fullName === 'greatscottgadgets/ubertooth'));

  const reconHits = searchCuratedGithubRepos('subdomain', 'recon');
  assert.ok(reconHits.some((r) => r.fullName === 'projectdiscovery/subfinder'));
});

test('recommendGithubToolsForJob prioritizes tools matching checked hardware inventory and active Gotchi', () => {
  const bleInventory: SavedHardwareInventoryState = {
    enabledCategories: { ble: true },
    ownedItemIds: { 'ble-ubertooth': true },
    notes: '',
    updatedAt: new Date().toISOString(),
  };

  const recs = recommendGithubToolsForJob({
    jobQuery: 'ble sniffing beacon',
    inventoryState: bleInventory,
    companionId: 'koalagotchi',
    masteryByRepoId: {},
  });

  assert.ok(recs.length > 0);
  const topNames = recs.slice(0, 3).map((r) => r.repo.name);
  assert.ok(topNames.includes('ubertooth') || topNames.includes('bettercap'));
  assert.ok(recs[0].hardwareMatched.length > 0 || recs[0].matchReasons.length > 0);
});

test('advanceAgentToolMastery transitions stages and builds bash implementation playbook', () => {
  const repo = CURATED_GITHUB_TOOL_REPOS.find((r) => r.name === 'nuclei');
  assert.ok(repo);

  const s0 = createEmptyGithubWorkspaceState();
  const step1 = advanceAgentToolMastery(s0, repo, 'echidnagotchi', 'discover');
  assert.equal(step1.record.stage, 'discovered');
  assert.equal(step1.record.masteryScore, 35);

  const step2 = advanceAgentToolMastery(step1.nextState, repo, 'echidnagotchi', 'master');
  assert.equal(step2.record.stage, 'mastered');
  assert.equal(step2.record.masteryScore, 75);

  const step3 = advanceAgentToolMastery(step2.nextState, repo, 'tassiegotchi', 'implement');
  assert.equal(step3.record.stage, 'implemented');
  assert.equal(step3.record.masteryScore, 100);
  assert.equal(step3.record.leadGotchi, 'tassiegotchi');

  const script = buildAgentRepoImplementationScript(repo, 'tassiegotchi');
  assert.ok(script.includes('projectdiscovery/nuclei'));
  assert.ok(script.includes(repo.runTemplate));
});

test('mergeLiveAndCuratedGithubRepos filters out unrelated spam/meta repos and deduplicates', () => {
  const curated = CURATED_GITHUB_TOOL_REPOS.slice(0, 2);
  const liveDuplicate = { ...curated[0], source: 'github-live' as const, stars: 99999 };
  const liveNoise = {
    ...curated[0],
    id: 'gh-live-noise',
    fullName: 'gege-circle/.github',
    name: '.github',
    owner: 'gege-circle',
    description: 'Random non-security profile readme',
    topics: [],
    stars: 9000,
    source: 'github-live' as const,
  };
  const liveNew = {
    ...curated[0],
    id: 'gh-live-new',
    fullName: 'example/ble-scanner',
    name: 'ble-scanner',
    owner: 'example',
    description: 'Open-source Bluetooth BLE packet sniffer and GATT security tool',
    topics: ['ble', 'security'],
    stars: 5400,
    source: 'github-live' as const,
  };
  const merged = mergeLiveAndCuratedGithubRepos([liveDuplicate, liveNoise, liveNew], curated, 'ble');
  assert.equal(merged.length, 3);
  assert.ok(merged.some((r) => r.fullName === 'example/ble-scanner'));
  assert.equal(merged.some((r) => r.fullName === 'gege-circle/.github'), false);
  assert.equal(isRelevantSecurityToolRepo({ name: '.github', fullName: 'org/.github' }), false);
  const q = buildGithubToolSearchQuery('ble', 'ble');
  assert.ok(q.includes('bluetooth') && q.includes('in:name,description'));
});
