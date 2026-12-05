import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRICING_TIERS,
  calculateTierPricing,
  formatInrAmount,
  validateDemoLeadForm,
  buildDemoWhatsAppUrl,
} from './landingPricing';

test('Starter Pack Smaller Units (<= 3 Halls) applies 50% Launch Offer and extra cycle discounts accurately', () => {
  const smaller = PRICING_TIERS.find((t) => t.id === 'smaller')!;

  const monthly = calculateTierPricing(smaller, 'monthly');
  assert.equal(monthly.regularMonthlyInr, 1999);
  assert.equal(monthly.effectiveMonthlyInr, 999);
  assert.equal(monthly.cycleTotalInr, 999);

  const quarterly = calculateTierPricing(smaller, 'quarterly');
  assert.equal(quarterly.extraDiscountPct, 10);
  assert.equal(quarterly.effectiveMonthlyInr, 899);
  assert.equal(quarterly.cycleTotalInr, 2697);

  const halfYearly = calculateTierPricing(smaller, 'halfYearly');
  assert.equal(halfYearly.extraDiscountPct, 15);
  assert.equal(halfYearly.effectiveMonthlyInr, 849);
  assert.equal(halfYearly.cycleTotalInr, 5094);

  const yearly = calculateTierPricing(smaller, 'yearly');
  assert.equal(yearly.extraDiscountPct, 25);
  assert.equal(yearly.effectiveMonthlyInr, 749);
  assert.equal(yearly.cycleTotalInr, 8988);
  assert.equal(yearly.totalSavingsInr, 1999 * 12 - 8988);
});

test('Starter Pack Larger Units (4+ Halls) applies 50% Launch Offer and extra cycle discounts accurately', () => {
  const larger = PRICING_TIERS.find((t) => t.id === 'larger')!;

  const monthly = calculateTierPricing(larger, 'monthly');
  assert.equal(monthly.regularMonthlyInr, 3499);
  assert.equal(monthly.effectiveMonthlyInr, 1749);
  assert.equal(monthly.cycleTotalInr, 1749);

  const quarterly = calculateTierPricing(larger, 'quarterly');
  assert.equal(quarterly.effectiveMonthlyInr, 1574);
  assert.equal(quarterly.cycleTotalInr, 4722);

  const halfYearly = calculateTierPricing(larger, 'halfYearly');
  assert.equal(halfYearly.effectiveMonthlyInr, 1487);
  assert.equal(halfYearly.cycleTotalInr, 8922);

  const yearly = calculateTierPricing(larger, 'yearly');
  assert.equal(yearly.effectiveMonthlyInr, 1312);
  assert.equal(yearly.cycleTotalInr, 15744);
});

test('formatInrAmount formats Indian numbering cleanly', () => {
  assert.equal(formatInrAmount(1999), '₹1,999');
  assert.equal(formatInrAmount(15744), '₹15,744');
});

test('validateDemoLeadForm enforces required fields and Indian mobile validation', () => {
  const invalid = validateDemoLeadForm({
    fullName: '',
    role: '',
    mobile: '12345',
    venueName: '',
    cityLocality: '',
    propertyType: '',
    challenges: [],
    callbackSlot: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.role);
  assert.ok(invalid.errors.mobile);
  assert.ok(invalid.errors.venueName);
  assert.ok(invalid.errors.cityLocality);

  const valid = validateDemoLeadForm({
    fullName: 'Karthik Sundaram',
    role: 'Owner / MD',
    mobile: '+91 98400 71245',
    venueName: 'Lotus Convention Hall',
    cityLocality: 'Velachery, Chennai',
    propertyType: 'Multi-Hall Banquet Venue (2–4 Halls)',
    challenges: ['Preventing Double Bookings'],
    callbackSlot: 'Morning (11:00 AM – 1:00 PM)',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalizedDigits, '+91 98400 71245');

  const url = buildDemoWhatsAppUrl({
    fullName: 'Karthik Sundaram',
    role: 'Owner / MD',
    mobile: '+91 98400 71245',
    venueName: 'Lotus Convention Hall',
    cityLocality: 'Velachery, Chennai',
    propertyType: 'Multi-Hall Banquet Venue (2–4 Halls)',
    challenges: ['Preventing Double Bookings'],
    callbackSlot: 'Morning (11:00 AM – 1:00 PM)',
  });
  assert.ok(url.startsWith('https://wa.me/918249770898?text='));
  assert.ok(decodeURIComponent(url).includes('Lotus Convention Hall'));
});
