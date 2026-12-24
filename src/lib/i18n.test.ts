import test from 'node:test';
import assert from 'node:assert/strict';
import { EN, formatStatusLabel, MR, translate, type TranslationKey } from './i18n';

test('English and Marathi dictionaries maintain exact key parity and non-empty values', () => {
  const enKeys = Object.keys(EN) as TranslationKey[];
  const mrKeys = Object.keys(MR) as TranslationKey[];

  assert.equal(enKeys.length, mrKeys.length, 'Key count mismatch between EN and MR');
  for (const key of enKeys) {
    assert.ok(key in MR, `Missing Marathi translation for ${key}`);
    assert.ok(MR[key].trim().length > 0, `Empty Marathi translation for ${key}`);
    assert.ok(EN[key].trim().length > 0, `Empty English translation for ${key}`);
  }
});

test('interpolation placeholders match between English and Marathi templates', () => {
  const extractVars = (str: string) =>
    [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();

  for (const key of Object.keys(EN) as TranslationKey[]) {
    assert.deepEqual(
      extractVars(MR[key]),
      extractVars(EN[key]),
      `Placeholder mismatch for translation key "${key}"`,
    );
  }
});

test('translate interpolates dynamic values accurately in both languages', () => {
  assert.equal(translate('en', 'buyer.tabActive', { count: 3 }), 'Active Requests (3)');
  assert.equal(translate('mr', 'buyer.tabActive', { count: 3 }), 'चालू विनंत्या (3)');
  assert.equal(
    translate('mr', 'buyer.metricWaveVal', { wave: 2, count: 5 }),
    'Wave 2 (5 अलर्ट)',
  );
});

test('formatStatusLabel translates workflow statuses to Marathi and preserves readable English fallback', () => {
  assert.equal(formatStatusLabel('en', 'offers_received'), 'offers received');
  assert.equal(formatStatusLabel('mr', 'offers_received'), 'ऑफर्स मिळाल्या');
  assert.equal(formatStatusLabel('mr', 'verified_alternative'), 'प्रमाणित पर्याय');
  assert.equal(formatStatusLabel('mr', 'unknown_status'), 'unknown status');
});
