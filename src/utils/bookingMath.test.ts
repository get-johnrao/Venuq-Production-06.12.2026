import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingLedger,
  calculateConcessionPercent,
  calculateNegotiatedRateFromConcession,
} from './bookingMath';
import { formatINR, calculateFromInclusiveRate } from './formatters';

test('F&B Fullstack: 45 Pax * ₹3,500 = ₹1,57,500 base subtotal with 18% GST', () => {
  const result = calculateBookingLedger({
    guaranteedPax: 45,
    publishedTariff: 3500,
    negotiatedNetRate: 3500,
    isHallRentalBilling: false,
    taxRatePercent: 18,
    secondaryHalls: [],
    defaultTaxRate: 18,
  });

  assert.equal(result.effectiveGPax, 45);
  assert.equal(result.baseSubtotal, 157500);
  assert.equal(result.additionalHallsSubtotal, 0);
  assert.equal(result.primaryTaxAmount, 28350);
  assert.equal(result.totalApplicableGst, 28350);
  assert.equal(result.computedFinalBillValue, 185850);
  assert.equal(result.discountAmount, 0);
});

test('Hall Rental mode: base subtotal equals negotiated hall tariff regardless of pax', () => {
  const result = calculateBookingLedger({
    guaranteedPax: 120,
    publishedTariff: 85000,
    negotiatedNetRate: 75000,
    isHallRentalBilling: true,
    taxRatePercent: 18,
    secondaryHalls: [],
    defaultTaxRate: 18,
  });

  assert.equal(result.baseSubtotal, 75000);
  assert.equal(result.primaryTaxAmount, 13500);
  assert.equal(result.computedFinalBillValue, 88500);
  assert.equal(result.discountAmount, 10000);
});

test('Additional Halls pre-tax rental rolls its GST into Applicable GST', () => {
  const result = calculateBookingLedger({
    guaranteedPax: 50,
    publishedTariff: 3500,
    negotiatedNetRate: 3000,
    isHallRentalBilling: false,
    taxRatePercent: 18,
    defaultTaxRate: 18,
    secondaryHalls: [
      {
        hallId: 'h2',
        hallName: 'Emerald Lawn',
        purpose: 'Reception',
        timingType: 'preset',
        session: '17:00-23:00',
        billingType: 'Hall Rent Only',
        rate: 25000,
        taxRatePercent: 18,
      },
      {
        hallId: 'h3',
        hallName: 'Poolside Deck',
        purpose: 'Dining / Buffet',
        timingType: 'preset',
        session: '17:00-23:00',
        billingType: 'Per Plate',
        rate: 1000,
        // Inherits live effectiveGPax = 50 when paxCount/allocatedPax omitted
      },
    ],
  });

  // Primary: 50 * 3000 = 150,000 -> GST 18% = 27,000
  // Additional Halls pre-tax: 25,000 + (50 * 1,000 = 50,000) = 75,000
  // Additional Halls GST: 4,500 + 9,000 = 13,500
  // Applicable GST: 27,000 + 13,500 = 40,500
  // Final Bill: 150,000 + 75,000 + 40,500 = 265,500
  assert.equal(result.baseSubtotal, 150000);
  assert.equal(result.additionalHallsSubtotal, 75000);
  assert.equal(result.primaryTaxAmount, 27000);
  assert.equal(result.additionalHallsTax, 13500);
  assert.equal(result.totalApplicableGst, 40500);
  assert.equal(result.computedFinalBillValue, 265500);
  assert.equal(result.discountAmount, 25000);
});

test('Concession % <-> Negotiated Net Rate bidirectional sync', () => {
  assert.equal(calculateNegotiatedRateFromConcession(3500, 10), 3150);
  assert.equal(calculateConcessionPercent(3500, 3150), 10);
  assert.equal(calculateConcessionPercent(3500, 4000), 0); // never negative
  assert.equal(calculateNegotiatedRateFromConcession(3500, 150), 0); // clamped at 100%
});

test('Tax-Inclusive Tariff back-calculation preserves accurate base rate', () => {
  const { baseRate, taxAmount } = calculateFromInclusiveRate(4130, 18);
  assert.equal(baseRate, 3500);
  assert.equal(taxAmount, 630);
});

test('formatINR enforces Indian comma grouping with zero space after ₹', () => {
  assert.equal(formatINR(157500), '₹1,57,500');
  assert.equal(formatINR(3500), '₹3,500');
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(-12500), '-₹12,500');
  assert.equal(formatINR(12345678), '₹1,23,45,678');
  assert.ok(!formatINR(157500).includes('₹ '), 'Must never contain a space after ₹');
});

test('Additional Hall Per Plate uses its own editable paxCount independent of primary hall pax', () => {
  const result = calculateBookingLedger({
    guaranteedPax: 140,
    publishedTariff: 2000,
    negotiatedNetRate: 2000,
    isHallRentalBilling: false,
    taxRatePercent: 5,
    defaultTaxRate: 5,
    secondaryHalls: [
      {
        hallId: 'aux-1',
        hallName: 'Ballroom 4',
        purpose: 'Pre-Function / Registration',
        timingType: 'preset',
        session: '17:00-23:00',
        billingType: 'Per Plate',
        paxCount: 40, // Separate from primary 140 Pax
        rate: 800,
        taxRatePercent: 5, // Inherited from primary hall
      },
      {
        hallId: 'aux-2',
        hallName: 'Boardroom B',
        purpose: 'VIP Lounge',
        timingType: 'preset',
        session: '17:00-23:00',
        billingType: 'Hall Rent Only',
        rate: 15000,
        taxRatePercent: 5,
      },
    ],
  });

  // Primary: 140 * 2000 = 280,000 -> 5% GST = 14,000
  // Aux 1: 40 * 800 = 32,000 -> 5% GST = 1,600
  // Aux 2: 15,000 -> 5% GST = 750
  assert.equal(result.baseSubtotal, 280000);
  assert.equal(result.additionalHallsSubtotal, 47000);
  assert.equal(result.additionalHallsTax, 2350);
  assert.equal(result.totalApplicableGst, 16350);
  assert.equal(result.computedFinalBillValue, 343350);
});

test('Package Inclusions & Privileges: chargeable services, per-service % and ₹ discounts, Master caps, and FOC privileges roll cleanly into booking ledger', () => {
  const inclusionsMaster = [
    {
      id: 'inc-av',
      name: 'Audio Visual (Podium Mic + PA System)',
      category: 'AV & Sound',
      pricingType: 'Chargeable' as const,
      defaultRate: 15000,
      allowDiscount: true,
      maxDiscountPercent: 25,
      taxRatePercent: 18,
      status: 'Active' as const,
    },
    {
      id: 'inc-led',
      name: 'LED Video Wall (8x12 ft P3 HD Display)',
      category: 'AV & Sound',
      pricingType: 'Chargeable' as const,
      defaultRate: 40000,
      allowDiscount: true,
      maxDiscountPercent: 20,
      taxRatePercent: 18,
      status: 'Active' as const,
    },
    {
      id: 'inc-dj',
      name: 'DJ Console & Intelligent Moving Head Lights',
      category: 'AV & Sound',
      pricingType: 'Chargeable' as const,
      defaultRate: 20000,
      allowDiscount: false,
      maxDiscountPercent: 0,
      taxRatePercent: 18,
      status: 'Active' as const,
    },
    {
      id: 'inc-wash',
      name: 'Complimentary Wash & Change Room',
      category: 'Amenities',
      pricingType: 'Complimentary' as const,
      defaultRate: 0,
      allowDiscount: true,
      maxDiscountPercent: 100,
      taxRatePercent: 18,
      status: 'Active' as const,
    },
  ];

  const ledger = calculateBookingLedger({
    guaranteedPax: 100,
    publishedTariff: 2000,
    negotiatedNetRate: 2000,
    isHallRentalBilling: false,
    taxRatePercent: 18,
    secondaryHalls: [],
    defaultTaxRate: 18,
    inclusionsMaster,
    inclusions: [
      'Audio Visual (Podium Mic + PA System)',
      'LED Video Wall (8x12 ft P3 HD Display)',
      'DJ Console & Intelligent Moving Head Lights',
      'Complimentary Wash & Change Room',
    ],
    detailedInclusions: [
      {
        id: 'inc-av',
        name: 'Audio Visual (Podium Mic + PA System)',
        standardRate: 15000,
        isFOC: false,
        discountPercent: 10, // 10% of 15,000 = 1,500 -> net 13,500
      },
      {
        id: 'inc-led',
        name: 'LED Video Wall (8x12 ft P3 HD Display)',
        standardRate: 40000,
        isFOC: false,
        discountPercent: 50, // Master cap is 20% -> clamped to 20% (8,000) -> net 32,000
      },
      {
        id: 'inc-dj',
        name: 'DJ Console & Intelligent Moving Head Lights',
        standardRate: 20000,
        isFOC: false,
        discountPercent: 15, // Master allowDiscount: false -> 0 discount -> net 20,000
      },
      {
        id: 'inc-wash',
        name: 'Complimentary Wash & Change Room',
        standardRate: 0,
        isFOC: true,
      },
    ],
  });

  // Base: 100 * 2,000 = 200,000 (18% GST = 36,000)
  // Inclusions Gross: 15,000 + 40,000 + 20,000 = 75,000
  // Inclusions Discounts: 1,500 + 8,000 + 0 = 9,500
  // Inclusions Net: 13,500 + 32,000 + 20,000 = 65,500 (18% GST = 2,430 + 5,760 + 3,600 = 11,790)
  // Total GST = 36,000 + 11,790 = 47,790
  // Final Bill = 200,000 + 65,500 + 47,790 = 313,290
  assert.equal(ledger.resolvedInclusions.length, 4);
  assert.equal(ledger.inclusionsGrossTotal, 75000);
  assert.equal(ledger.inclusionsDiscountTotal, 9500);
  assert.equal(ledger.inclusionsSubtotal, 65500);
  assert.equal(ledger.inclusionsTax, 11790);
  assert.equal(ledger.totalApplicableGst, 47790);
  assert.equal(ledger.computedFinalBillValue, 313290);
  assert.equal(ledger.discountAmount, 9500);
});

test('Package Inclusions legacy string-only fallback resolves Chargeable & Complimentary defaults from Masters', () => {
  const inclusionsMaster = [
    {
      id: 'inc-1',
      name: 'LED Video Wall',
      category: 'AV & Sound',
      pricingType: 'Chargeable' as const,
      defaultRate: 25000,
      taxRatePercent: 18,
      status: 'Active' as const,
    },
    {
      id: 'inc-2',
      name: 'High Lumens Projector',
      category: 'AV & Sound',
      pricingType: 'Complimentary' as const,
      defaultRate: 0,
      status: 'Active' as const,
    },
  ];

  const ledger = calculateBookingLedger({
    guaranteedPax: 50,
    publishedTariff: 1000,
    negotiatedNetRate: 1000,
    isHallRentalBilling: false,
    taxRatePercent: 18,
    secondaryHalls: [],
    defaultTaxRate: 18,
    inclusions: ['LED Video Wall', 'High Lumens Projector'],
    inclusionsMaster,
  });

  // Base 50,000 + LED 25,000 = 75,000 -> 18% GST = 13,500 -> Total 88,500
  assert.equal(ledger.resolvedInclusions.length, 2);
  assert.equal(ledger.resolvedInclusions[0].isChargeable, true);
  assert.equal(ledger.resolvedInclusions[1].isChargeable, false);
  assert.equal(ledger.inclusionsSubtotal, 25000);
  assert.equal(ledger.inclusionsTax, 4500);
  assert.equal(ledger.computedFinalBillValue, 88500);
});

test('Additional Meal Sessions: multi-day Per Plate & Flat sessions with independent discounts & GST roll cleanly into consolidated bill with zero duplication', () => {
  const ledger = calculateBookingLedger({
    guaranteedPax: 200,
    publishedTariff: 1500,
    negotiatedNetRate: 1500,
    isHallRentalBilling: false,
    taxRatePercent: 18,
    secondaryHalls: [],
    defaultTaxRate: 18,
    additionalSessions: [
      {
        id: 'ms-1',
        sessionName: 'Morning Hi-Tea & Break',
        eventDate: '2026-12-10',
        startTime: '10:30',
        endTime: '11:30',
        hallId: 'hall-sapphire',
        hallName: 'Sapphire Banquet Suite',
        paxCount: 150,
        menuCategory: 'Veg Only',
        billingMode: 'Per Plate',
        publishedRate: 400,
        discountPercent: 10, // Net 360/pax -> 150 * 360 = 54,000; Gross = 60,000; Disc = 6,000
        negotiatedRate: 360,
        taxRatePercent: 18, // GST = 9,720
      },
      {
        id: 'ms-2',
        sessionName: 'Day 2 Executive Breakfast',
        eventDate: '2026-12-11',
        startTime: '08:00',
        endTime: '10:00',
        hallId: 'hall-sapphire',
        hallName: 'Sapphire Banquet Suite',
        paxCount: 120,
        menuCategory: 'Veg Only',
        billingMode: 'Flat',
        publishedRate: 50000,
        discountPercent: 20, // Net 40,000; Gross = 50,000; Disc = 10,000
        negotiatedRate: 40000,
        taxRatePercent: 5, // GST = 2,000
      },
    ],
  });

  // Primary Base: 200 * 1,500 = 300,000 (18% GST = 54,000)
  // Session 1: 150 * 360 = 54,000 (18% GST = 9,720; Disc = 6,000)
  // Session 2: Flat 40,000 (5% GST = 2,000; Disc = 10,000)
  // Additional Sessions Subtotal = 94,000; Tax = 11,720; Discount = 16,000
  // Combined GST = 54,000 + 11,720 = 65,720
  // Combined Final Bill = 300,000 + 94,000 + 65,720 = 459,720 (ZERO duplication!)
  assert.equal(ledger.baseSubtotal, 300000);
  assert.equal(ledger.additionalHallsSubtotal, 0);
  assert.equal(ledger.additionalSessionsGrossTotal, 110000);
  assert.equal(ledger.additionalSessionsDiscountTotal, 16000);
  assert.equal(ledger.additionalSessionsSubtotal, 94000);
  assert.equal(ledger.additionalSessionsTax, 11720);
  assert.equal(ledger.totalApplicableGst, 65720);
  assert.equal(ledger.computedFinalBillValue, 459720);
  assert.equal(ledger.discountAmount, 16000);
  assert.equal(ledger.resolvedAdditionalSessions.length, 2);
});



