import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOTQUBE_PLANS,
  calculateQuotationCommercials,
  computeExecutiveDashboardMetrics,
  createSeedHotQubeEnquiries,
  createSeedHotQubeQuotations,
  generateNextEnquiryRef,
  generateNextQuotationRef,
  recommendTierForHallCount,
  buildQuotationSummaryText,
} from './hotqubeCrmEngine';
import {
  serializeEnquiryToSheetRow,
  parseSheetRowToEnquiry,
  extractSpreadsheetIdFromInput,
} from './hotqubeSheetsSync';

test('calculateQuotationCommercials matches 6 halls + 2 extra users + 12M = Rs 38,400', () => {
  const summary = calculateQuotationCommercials({
    tier: 'Growth',
    pricingMode: 'per_hall',
    hallCount: 6,
    maxBaseHalls: 2,
    baseMonthlyRate: 1500,
    perHallMonthlyRate: 500,
    departments: 8,
    includedUsernames: 16,
    additionalUsernames: 2,
    additionalUserMonthlyRate: 100,
    billingPeriodMonths: 12,
    discountPercent: 0,
    implementationCharge: 0,
    includeGst: false,
    gstPercent: 18,
    freeTrialDays: 30,
  });

  assert.equal(summary.propertyLicenceMonthly, 3000);
  assert.equal(summary.additionalUserFeesMonthly, 200);
  assert.equal(summary.monthlyRecurringDiscount, 0);
  assert.equal(summary.effectiveMonthlySubscription, 3200);
  assert.equal(summary.periodSubscriptionSubtotal, 38400);
  assert.equal(summary.gstAmount, 0);
  assert.equal(summary.totalQuotationValue, 38400);
});

test('calculateQuotationCommercials handles Starter flat base, discount, implementation fee, and 18% GST', () => {
  const starter = DEFAULT_HOTQUBE_PLANS.Starter;
  const summary = calculateQuotationCommercials({
    tier: 'Starter',
    pricingMode: starter.pricingMode,
    hallCount: 2,
    maxBaseHalls: starter.maxBaseHalls,
    baseMonthlyRate: starter.baseMonthlyRate,
    perHallMonthlyRate: starter.perHallMonthlyRate,
    departments: 4,
    includedUsernames: starter.includedUsernames,
    additionalUsernames: 1,
    additionalUserMonthlyRate: starter.additionalUserMonthlyRate,
    billingPeriodMonths: 6,
    discountPercent: 10,
    implementationCharge: 2000,
    includeGst: true,
    gstPercent: 18,
    freeTrialDays: 30,
  });

  assert.equal(summary.propertyLicenceMonthly, 999);
  assert.equal(summary.monthlyRecurringDiscount, 100); // Math.round(99.9)
  assert.equal(summary.effectiveMonthlySubscription, 999); // 999 + 100 - 100
  assert.equal(summary.periodSubscriptionSubtotal, 5994);
  assert.equal(summary.taxableAmount, 7994);
  assert.equal(summary.gstAmount, Math.round(7994 * 0.18));
  assert.equal(summary.totalQuotationValue, 7994 + Math.round(7994 * 0.18));
});

test('generateNextEnquiryRef and generateNextQuotationRef increment sequentially', () => {
  const nextEnq = generateNextEnquiryRef(
    [{ refNo: 'VQ/ENQ/2026/00001' }, { refNo: 'VQ/ENQ/2026/00005' }],
    2026
  );
  assert.equal(nextEnq, 'VQ/ENQ/2026/00006');

  const nextQtn = generateNextQuotationRef([{ refNo: 'VQ/QTN/2026/00001' }], 2026);
  assert.equal(nextQtn, 'VQ/QTN/2026/00002');
});

test('recommendTierForHallCount maps Starter/Growth/Enterprise cleanly', () => {
  assert.equal(recommendTierForHallCount(1), 'Starter');
  assert.equal(recommendTierForHallCount(2), 'Starter');
  assert.equal(recommendTierForHallCount(4), 'Growth');
  assert.equal(recommendTierForHallCount(6), 'Growth');
  assert.equal(recommendTierForHallCount(8), 'Enterprise');
});

test('computeExecutiveDashboardMetrics detects overdue, today follow-ups, hot leads & funnel', () => {
  const enquiries = createSeedHotQubeEnquiries('2026-12-01');
  const quotations = createSeedHotQubeQuotations('2026-12-01');
  const metrics = computeExecutiveDashboardMetrics({
    enquiries,
    quotations,
    subscriptions: [],
    todayIso: '2026-12-01',
  });

  assert.equal(metrics.overdueFollowUps.length, 1);
  assert.equal(metrics.overdueFollowUps[0].propertyName, 'Southern Grand Hotel');
  assert.equal(metrics.todayFollowUps.length, 1);
  assert.equal(metrics.todayFollowUps[0].propertyName, 'Sri Balaji Mahal');
  assert.equal(metrics.hotLeadsAwaitingQuote.length, 2);
  assert.equal(metrics.convertedCount, 1);
  assert.equal(metrics.stageFunnel.length, 10);
});

test('buildQuotationSummaryText includes key commercial metadata', () => {
  const [quote] = createSeedHotQubeQuotations('2026-12-01');
  const text = buildQuotationSummaryText(quote);
  assert.ok(text.includes('VQ/QTN/2026/00001'));
  assert.ok(text.includes('Sri Lakshmi Convention Centre'));
  assert.ok(text.includes('30 days'));
});

test('Google Sheets row serialization and parsing round-trips cleanly', () => {
  const [sample] = createSeedHotQubeEnquiries('2026-12-01');
  const row = serializeEnquiryToSheetRow(sample);
  const parsed = parseSheetRowToEnquiry(row, 0, '2026-12-01T12:00:00.000Z');
  assert.ok(parsed);
  assert.equal(parsed.id, sample.id);
  assert.equal(parsed.refNo, sample.refNo);
  assert.equal(parsed.propertyName, sample.propertyName);
  assert.equal(parsed.hallCount, sample.hallCount);
  assert.equal(parsed.stage, sample.stage);
  assert.equal(parsed.temperature, sample.temperature);
  assert.equal(parsed.estimatedMonthlyValue, sample.estimatedMonthlyValue);

  assert.equal(
    extractSpreadsheetIdFromInput(
      'https://docs.google.com/spreadsheets/d/1AbC_xYz1234567890/edit#gid=0'
    ),
    '1AbC_xYz1234567890'
  );
});
