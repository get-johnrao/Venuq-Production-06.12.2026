import test from 'node:test';
import assert from 'node:assert/strict';
import type { Enquiry, VenueBrochureMasterConfig } from '../types';
import {
  buildProformaRevisionSnapshot,
  computeQuoteFingerprint,
  resolveEffectiveBrochureSections,
  resolveProformaActionState,
  validateVenueMgOverride,
} from './salesWorkflowEngine';

const makeBaseEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry => ({
  id: 'enq-test-1',
  unitCode: 'IN00',
  refNo: '26110001',
  enquiryDate: '2026-11-25',
  guestName: 'Arjun Malhotra',
  companyName: 'Apex Ventures',
  businessSource: 'Direct Walk-in',
  accountHandler: 'Priya Nair',
  eventDate: '2026-12-05',
  eventType: 'Corporate Conference',
  boardToRead: 'Apex Annual Summit',
  hallId: 'hall-grand',
  hallName: 'Grand Showcase Ballroom',
  seatingArrangement: 'Cluster',
  gPax: 200,
  session: '09:00-18:00',
  menu: 'Veg',
  rateBillingType: 'F&B Fullstack',
  quotedBaseRate: 2500,
  taxRatePercent: 18,
  inclusions: [],
  status: 'Portfolio Created',
  finalStatus: 'Tentative',
  createdAt: '2026-11-25T09:00:00.000Z',
  updatedAt: '2026-11-25T09:00:00.000Z',
  createdBy: 'Priya Nair',
  updatedBy: 'Priya Nair',
  ...overrides,
});

test('resolveProformaActionState returns SEND_INITIAL before any Proforma is sent', () => {
  const enquiry = makeBaseEnquiry();
  const state = resolveProformaActionState(enquiry);
  assert.equal(state.state, 'SEND_INITIAL');
  assert.equal(state.label, 'Send Proforma Invoice');
  assert.equal(state.currentVersion, 0);
  assert.equal(state.nextVersion, 1);
  assert.equal(state.isDirtySinceLastProforma, false);
});

test('resolveProformaActionState returns REPRINT_CURRENT after v1 sent with zero changes', () => {
  const enquiry = makeBaseEnquiry();
  const v1 = buildProformaRevisionSnapshot({
    enquiry,
    seriesPrefix: 'PI/IN00/',
    issuedBy: 'Priya Nair',
  });
  assert.equal(v1.version, 1);
  assert.equal(v1.proformaNo, 'PI/IN00/26110001');
  assert.equal(v1.finalBillValue, 590000); // 200 * 2500 = 5,00,000 + 18% GST = 5,90,000

  const withV1 = makeBaseEnquiry({
    proformaSentAt: v1.issuedAt,
    status: 'Quote Shared',
    proformaRevisions: [v1],
  });

  const state = resolveProformaActionState(withV1);
  assert.equal(state.state, 'REPRINT_CURRENT');
  assert.equal(state.label, 'Reprint Proforma Invoice');
  assert.equal(state.currentVersion, 1);
  assert.equal(state.isDirtySinceLastProforma, false);
  assert.equal(state.deltaFromLatest, 0);
});

test('resolveProformaActionState switches to SEND_REVISED with accurate rupee delta when quote changes', () => {
  const enquiry = makeBaseEnquiry();
  const v1 = buildProformaRevisionSnapshot({
    enquiry,
    seriesPrefix: 'PI/IN00/',
    issuedBy: 'Priya Nair',
  });

  // Renegotiated rate from 2500 -> 2200 per plate
  const renegotiated = makeBaseEnquiry({
    quotedBaseRate: 2200,
    proformaSentAt: v1.issuedAt,
    status: 'Negotiation',
    proformaRevisions: [v1],
  });

  const state = resolveProformaActionState(renegotiated);
  assert.equal(state.state, 'SEND_REVISED');
  assert.equal(state.label, 'Send Revised Proforma');
  assert.equal(state.currentVersion, 1);
  assert.equal(state.nextVersion, 2);
  assert.equal(state.isDirtySinceLastProforma, true);
  // 200 * 2200 * 1.18 = 519,200 vs 590,000 => delta -70,800
  assert.equal(state.currentFinalBillValue, 519200);
  assert.equal(state.deltaFromLatest, -70800);

  // Issuing v2 returns cleanly back to REPRINT_CURRENT
  const v2 = buildProformaRevisionSnapshot({
    enquiry: renegotiated,
    seriesPrefix: 'PI/IN00/',
    issuedBy: 'Priya Nair',
    revisionReason: 'Matched competitor quote after GM approval',
  });
  assert.equal(v2.version, 2);
  assert.equal(v2.proformaNo, 'PI/IN00/26110001-R2');
  assert.equal(v2.deltaFromPrevious, -70800);

  const afterV2 = { ...renegotiated, proformaRevisions: [v1, v2] };
  const postV2State = resolveProformaActionState(afterV2);
  assert.equal(postV2State.state, 'REPRINT_CURRENT');
  assert.equal(postV2State.currentVersion, 2);
});

test('computeQuoteFingerprint detects Additional Meal Session changes', () => {
  const base = makeBaseEnquiry();
  const fp1 = computeQuoteFingerprint(base);
  const withSession = makeBaseEnquiry({
    additionalSessions: [
      {
        id: 'ms-1',
        sessionName: 'Morning Hi-Tea',
        eventDate: '2026-12-05',
        startTime: '09:00',
        endTime: '11:00',
        hallId: 'hall-sapphire',
        hallName: 'Sapphire Suite',
        paxCount: 100,
        menuCategory: 'Veg',
        billingMode: 'Per Plate',
        publishedRate: 500,
        discountPercent: 10,
        negotiatedRate: 450,
        taxRatePercent: 18,
      },
    ],
  });
  const fp2 = computeQuoteFingerprint(withSession);
  assert.notEqual(fp1.fingerprint, fp2.fingerprint);
  assert.equal(fp2.finalBillValue - fp1.finalBillValue, 53100); // 100 * 450 * 1.18
});

test('validateVenueMgOverride enforces mandatory reason when pax is below hall MG', () => {
  assert.equal(validateVenueMgOverride(350, 350).isValid, true);
  assert.equal(validateVenueMgOverride(350, 350).isBelowMg, false);

  const missingReason = validateVenueMgOverride(200, 350, '');
  assert.equal(missingReason.isBelowMg, true);
  assert.equal(missingReason.isValid, false);

  const validOverride = validateVenueMgOverride(200, 350, 'Off-peak weekday corporate discount approved by GM');
  assert.equal(validOverride.isBelowMg, true);
  assert.equal(validOverride.isValid, true);
});

test('resolveEffectiveBrochureSections prefers hall-specific sections and falls back to property defaults', () => {
  const config: VenueBrochureMasterConfig = {
    defaultSiteVisitInvite: 'Visit us!',
    defaultIncludeIndicativeBallpark: false,
    whatsappIntroTemplate: 'Hello',
    emailSubjectTemplate: 'Venue Kit',
    propertyDefaultSections: [
      {
        id: 'sec-def-1',
        header: 'THE PROPERTY',
        heading: 'Default Overview',
        bodyText: 'Welcome',
        images: [{ id: 'img-1', url: 'https://example.com/a.jpg', caption: 'Lobby' }],
        links: [{ id: 'lnk-1', label: 'Google Maps', url: 'https://maps.google.com/?q=hotel', kind: 'maps' }],
        isActive: true,
        order: 1,
      },
    ],
    hallSections: {
      'hall-grand': [
        {
          id: 'sec-grand-1',
          header: 'BALLROOM',
          heading: 'Grand Showcase Ballroom',
          bodyText: '5,000 sq ft pillarless',
          images: [{ id: 'img-g1', url: 'https://example.com/ballroom.jpg', caption: 'Ballroom' }],
          links: [{ id: 'lnk-g1', label: 'Maps', url: 'https://maps.google.com/?q=ballroom', kind: 'maps' }],
          isActive: true,
          order: 1,
        },
      ],
    },
  };

  const grandBrochure = resolveEffectiveBrochureSections(config, 'hall-grand');
  assert.equal(grandBrochure.isHallSpecific, true);
  assert.equal(grandBrochure.sections[0].heading, 'Grand Showcase Ballroom');
  assert.equal(grandBrochure.allImages.length, 1);
  assert.equal(grandBrochure.mapsLink?.label, 'Maps');

  const fallbackBrochure = resolveEffectiveBrochureSections(config, 'hall-unknown');
  assert.equal(fallbackBrochure.isHallSpecific, false);
  assert.equal(fallbackBrochure.sections[0].heading, 'Default Overview');
});

test('formatSiteVisitScheduleLabel, formatSiteVisitContactLine, and buildVenueShowcaseShareText format date, time, and contact person cleanly', async () => {
  const {
    formatSiteVisitScheduleLabel,
    formatSiteVisitContactLine,
    buildVenueShowcaseShareText,
  } = await import('./salesWorkflowEngine');

  assert.equal(formatSiteVisitScheduleLabel('2026-12-02', '16:00'), '02 Dec 2026 at 4:00 PM');
  assert.equal(formatSiteVisitScheduleLabel('2026-12-02', '09:30'), '02 Dec 2026 at 9:30 AM');
  assert.equal(formatSiteVisitScheduleLabel('2026-12-02', '00:15'), '02 Dec 2026 at 12:15 AM');
  assert.equal(formatSiteVisitScheduleLabel('2026-12-02', ''), '02 Dec 2026');
  assert.equal(formatSiteVisitScheduleLabel('', '14:45'), '2:45 PM');
  assert.equal(formatSiteVisitScheduleLabel('', '', 'Tomorrow evening'), 'Tomorrow evening');

  const contact = {
    userId: 'u-sales-1',
    name: 'Priya Nair',
    designation: 'Sales Manager',
    phone: '+91 98401 23456',
    email: 'priya@hotel.com',
  };
  assert.equal(
    formatSiteVisitContactLine(contact),
    'Priya Nair (Sales Manager) · +91 98401 23456 · priya@hotel.com'
  );

  const share = buildVenueShowcaseShareText({
    enquiry: makeBaseEnquiry({
      guestName: 'Meera Krishnan',
      hallName: 'Grand Showcase Ballroom',
      eventDate: '2026-12-15',
      session: '17:00-23:00',
      seatingArrangement: 'Cluster',
      gPax: 200,
      eventType: 'Wedding Reception',
      accountHandler: 'Priya Nair',
    }),
    activeUnit: {
      code: 'TN01',
      name: 'Grand Horizon Chennai',
      city: 'Chennai',
      phone: '+91 44 2815 6000',
      email: 'banquets@grandhorizon.in',
      isActive: true,
    } as any,
    brochure: {
      isHallSpecific: false,
      sections: [],
      allImages: [],
      allLinks: [],
      siteVisitInvite: 'We warmly invite you for a private walkthrough.',
      defaultIncludeIndicativeBallpark: false,
    },
    includeBallpark: false,
    siteVisitDate: '2026-12-02',
    siteVisitTime: '16:00',
    siteVisitContact: contact,
  });

  assert.ok(share.body.includes('Scheduled Venue Walkthrough: 02 Dec 2026 at 4:00 PM'));
  assert.ok(
    share.body.includes(
      'Walkthrough Contact Person: Priya Nair (Sales Manager) · +91 98401 23456 · priya@hotel.com'
    )
  );
});

