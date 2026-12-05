import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFaqPageJsonLd,
  HOTQUBE_DISPLAY_DOMAIN,
  HOTQUBE_URL,
  VENUQ_FAQS,
} from './faqs';

test('contains at least 30 distinct FAQs with sequential numbers and unique questions', () => {
  assert.ok(VENUQ_FAQS.length >= 30, `Expected at least 30 FAQs, got ${VENUQ_FAQS.length}`);

  const ids = new Set<string>();
  const questions = new Set<string>();
  VENUQ_FAQS.forEach((faq, index) => {
    assert.equal(faq.number, index + 1);
    assert.equal(ids.has(faq.id), false, `Duplicate FAQ id: ${faq.id}`);
    assert.equal(questions.has(faq.question.toLowerCase()), false, `Duplicate question: ${faq.question}`);
    assert.ok(faq.question.trim().endsWith('?'), `FAQ #${faq.number} should end with '?'`);
    assert.ok(faq.answer.trim().length >= 80, `FAQ #${faq.number} answer should be thorough`);
    ids.add(faq.id);
    questions.add(faq.question.toLowerCase());
  });
});

test('at least 10 FAQs explicitly promote www.HotqubeHospitality.com', () => {
  const promoted = VENUQ_FAQS.filter(
    (faq) =>
      faq.hotqubePromoted &&
      faq.answer.includes(HOTQUBE_DISPLAY_DOMAIN) &&
      Boolean(faq.hotqubeLinkLabel)
  );
  assert.ok(
    promoted.length >= 10,
    `Expected at least 10 FAQs promoting ${HOTQUBE_DISPLAY_DOMAIN}, got ${promoted.length}`
  );
  assert.equal(HOTQUBE_URL, 'https://www.hotqubehospitality.com');
});

test('FAQs contain zero pricing references, deprecated numbers, or restricted names', () => {
  for (const faq of VENUQ_FAQS) {
    const combined = `${faq.question} ${faq.answer} ${faq.hotqubeLinkLabel || ''}`;
    assert.equal(
      /\b(?:91761|44738|1999|3499)\b|\bRs\.|₹|Hotel Residency|John \(SuperAdmin\)/i.test(combined),
      false,
      `Restricted term found in FAQ #${faq.number}`
    );
  }
});

test('buildFaqPageJsonLd produces valid Schema.org FAQPage structured data for all FAQs', () => {
  const jsonLd = buildFaqPageJsonLd(VENUQ_FAQS);
  assert.equal(jsonLd['@context'], 'https://schema.org');
  assert.equal(jsonLd['@type'], 'FAQPage');
  assert.equal(jsonLd.mainEntity.length, VENUQ_FAQS.length);
  assert.equal(jsonLd.mainEntity[0]['@type'], 'Question');
  assert.equal(jsonLd.mainEntity[0].acceptedAnswer['@type'], 'Answer');
});
