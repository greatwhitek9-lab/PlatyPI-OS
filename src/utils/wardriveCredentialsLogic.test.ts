import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalWirelessReport,
  buildPortableWardriveEnvSnippet,
  continuousRecordsToLiveDetections,
  formatUserLocationBadge,
  maskSecretPreview,
  normalizeUserLocation,
  parseStoredUserLocation,
  validateWardriftCredentials,
  validateWigleCredentials,
} from './wardriveCredentialsLogic.ts';

describe('wardriveCredentialsLogic', () => {
  it('validates WiGLE API Name and Token properly and rejects whitespace or colons in name', () => {
    const ok = validateWigleCredentials('AID1234567890abcdef', 'tok_secret_987654321');
    assert.equal(ok.valid, true);
    assert.equal(ok.sanitized.apiName, 'AID1234567890abcdef');

    const badColon = validateWigleCredentials('AID:bad', 'tok12345');
    assert.equal(badColon.valid, false);

    const missing = validateWigleCredentials('', '');
    assert.equal(missing.valid, false);
    assert.equal(missing.errors.length, 2);
  });

  it('validates Wardrift HTTPS endpoints and blocks private, loopback, and non-HTTPS URLs', () => {
    const good = validateWardriftCredentials(
      'FieldUnit01',
      'https://ingest.wardrift.example.com/v1/upload',
      'wd_live_secret_key_001'
    );
    assert.equal(good.valid, true);
    assert.equal(good.sanitized.host, 'ingest.wardrift.example.com');
    assert.equal(good.sanitized.name, 'FieldUnit01');

    const blockedUrls = [
      'http://ingest.wardrift.example.com/upload',
      'https://localhost/upload',
      'https://127.0.0.1/upload',
      'https://10.0.0.5/upload',
      'https://172.16.4.10/upload',
      'https://192.168.1.1/upload',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/upload',
      'https://user:pass@ingest.wardrift.example.com/upload',
      'https://metadata/computeMetadata',
    ];

    for (const url of blockedUrls) {
      const res = validateWardriftCredentials('Unit', url, 'key_12345');
      assert.equal(res.valid, false, `Expected URL to be rejected: ${url}`);
    }
  });

  it('masks secret previews without exposing raw tokens', () => {
    assert.equal(maskSecretPreview(''), '');
    assert.equal(maskSecretPreview('short'), '••••••');
    assert.equal(maskSecretPreview('1234567890'), '12••••90');
    assert.equal(maskSecretPreview('AID99887766554433'), 'AID9••••••433');
    assert.ok(!maskSecretPreview('super_secret_token_999').includes('secret'));
  });

  it('generates a clean portable .env snippet with both WiGLE and Wardrift keys and names', () => {
    const env = buildPortableWardriveEnvSnippet({
      wigleApiName: 'AIDtest123',
      wigleApiToken: 'tok_abc',
      wardriftName: 'OutbackScout',
      wardriftApiUrl: 'https://api.wardrift.example.com/upload',
      wardriftApiKey: 'wd_key_123',
    });
    assert.match(env, /WIGLE_API_NAME="AIDtest123"/);
    assert.match(env, /WIGLE_API_TOKEN="tok_abc"/);
    assert.match(env, /WARDRIFT_NAME="OutbackScout"/);
    assert.match(env, /WARDRIFT_API_URL="https:\/\/api\.wardrift\.example\.com\/upload"/);
    assert.match(env, /WARDRIFT_API_KEY="wd_key_123"/);
  });

  it('normalizes user location without defaulting to Australia and formats readable badges', () => {
    const unset = parseStoredUserLocation(null);
    assert.equal(unset.lat, null);
    assert.equal(unset.lon, null);
    assert.equal(unset.source, 'unset');
    assert.equal(formatUserLocationBadge(unset), 'Around You · Local Sensor Origin');

    const nyc = normalizeUserLocation(40.7128, -74.006, 'gps', 'My Live GPS');
    assert.equal(nyc.lat, 40.7128);
    assert.equal(nyc.lon, -74.006);
    assert.match(formatUserLocationBadge(nyc), /My Live GPS \(40\.713°N, 74\.006°W\)/);
  });

  it('converts continuous Wi-Fi records into live radar detections and builds local wireless signal report', () => {
    const detections = continuousRecordsToLiveDetections([
      {
        bssid: 'AA:BB:CC:11:22:33',
        ssid: 'Airport_Free_Guest',
        band: '2.4 GHz',
        channel: 'CH 6',
        security: 'Open',
        vendor: 'Unknown',
        rssiDbm: -52,
        peakRssiDbm: -49,
        firstSeenIso: '2026-01-01T00:00:00Z',
        lastSeenIso: '2026-01-01T00:01:00Z',
        seenCount: 4,
        captiveStatus: 'likely-captive',
        captiveReason: 'Open network + guest keyword',
      },
      {
        bssid: '58:96:1D:44:55:66',
        ssid: 'Flock_Node_04',
        band: '2.4 GHz',
        channel: 'CH 1',
        security: 'WPA2',
        vendor: 'Flock Safety',
        rssiDbm: -64,
        peakRssiDbm: -60,
        firstSeenIso: '2026-01-01T00:00:00Z',
        lastSeenIso: '2026-01-01T00:01:00Z',
        seenCount: 2,
        captiveStatus: 'standard-secured',
        captiveReason: 'Secured access point',
      },
    ]);

    assert.equal(detections.length, 2);
    assert.equal(detections[0].transport, 'WIFI');
    assert.match(detections[0].securityOrClass, /Captive Portal/);
    assert.equal(detections[1].category, 'flock-camera');

    const report = buildLocalWirelessReport(
      detections,
      normalizeUserLocation(37.7749, -122.4194, 'gps'),
      5,
      '2026-01-01T00:01:00Z'
    );
    assert.equal(report.totalSignals, 2);
    assert.equal(report.wifiCount, 2);
    assert.equal(report.openOrCaptiveCount, 1);
    assert.equal(report.camerasAndDronesCount, 1);
    assert.equal(report.strongestSignal?.label, 'Airport_Free_Guest');
    assert.match(report.textSummary, /Airport_Free_Guest/);
    assert.match(report.textSummary, /37\.775°N, 122\.419°W/);
  });
});
