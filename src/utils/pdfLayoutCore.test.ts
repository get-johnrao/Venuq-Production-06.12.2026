import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Enquiry,
  HotelUnit,
  PaymentReceipt,
  ProformaInvoiceSettings,
  QuotationSettingsConfig,
  TaxInvoice,
  VenueHall,
} from '../types';
import { formatPdfINR, resolvePropertyHeader, sanitizePdfText } from './pdfLayoutCore';
import {
  generateEnquirySummaryPdf,
  generateFinalTaxInvoicePdf,
  generateProformaInvoicePdf,
} from './lifecyclePdfGenerator';
import { generatePaymentReceiptPdf } from './pdfReceiptGenerator';
import { generateBEOPdf } from './beoPdfGenerator';
import { generateBanquetQuotationPdf } from './pdfQuotationGenerator';

const kochiUnit: HotelUnit = {
  code: 'KL01',
  name: 'The Grand Palace Kochi',
  subtitle: 'Luxury Waterfront Convention & Banquets',
  city: 'Kochi',
  address: 'Marine Drive Promenade, Ernakulam, Kochi - 682031',
  phone: '+91 484 234 5678',
  email: 'banquets@grandpalacekochi.com',
  website: 'https://grandpalacekochi.com',
  gstin: '32AABCG9876K1Z4',
  defaultProformaPrefix: 'PI-KL01-',
  defaultBankName: 'Federal Bank Ltd',
  defaultAccountNumber: '11020200456789',
  defaultIfscCode: 'FDRL0001102',
  defaultBranch: 'Marine Drive, Kochi',
  defaultUpiVpa: 'grandpalacekochi@fbl',
  status: 'Active',
  createdAt: '2026-01-01T00:00:00Z',
};

const corporateHqUnit: HotelUnit = {
  code: 'IN00',
  name: 'VenuQ Corporate HQ',
  subtitle: 'Corporate Hospitality Tower, India HQ',
  city: 'Bengaluru',
  address: 'Corporate Hospitality Tower, MG Road, Bengaluru - 560001',
  phone: '+91 80 4123 9900',
  email: 'banquets@venuqhq.com',
  gstin: '29AABCV1111Q1Z9',
  status: 'Active',
  createdAt: '2026-01-01T00:00:00Z',
};

const staleLegacyQuotationSettings: QuotationSettingsConfig = {
  hotelName: 'The Residency Towers',
  hotelSubtitle: 'Banquet & Convention Center',
  hotelAddress: '115, Sir Thyagaraya Road, T. Nagar, Chennai - 600017',
  hotelPhone: '+91 44 2815 6363',
  hotelEmail: 'banquets@theresidency.com',
  hotelWebsite: 'www.theresidency.com',
  hotelGstin: '33AAACT1234A1Z1',
  accentColor: '#0F766E',
  sections: [
    {
      id: 'sec-1',
      title: 'Welcome Proposal',
      contentHtml: '<p>Dear {{guestName}}, welcome to {{hallName}} for {{gPax}} guests.</p>',
      isEnabled: true,
      order: 1,
    },
  ],
};

const kochiProformaSettings: ProformaInvoiceSettings = {
  seriesPrefix: 'PI-KL01-',
  validityDays: 7,
  bankName: 'Federal Bank Ltd',
  accountNumber: '11020200456789',
  ifscCode: 'FDRL0001102',
  branch: 'Marine Drive, Kochi',
  upiVpa: 'grandpalacekochi@fbl',
  defaultPaymentTerms: '50% advance within 7 days to lock hall exclusively. Balance 48 hours prior to event.',
  legalClauses: 'All disputes subject to Kochi jurisdiction. GST levied as per statutory slabs.',
};

const sampleVenue: VenueHall = {
  id: 'hall-kochi-1',
  name: 'Malabar Grand Ballroom',
  areaSqFt: 6800,
  maxCapacity: 450,
  baseRental: 120000,
  status: 'Active',
  defaultMg: 100,
  layouts: {
    Theatre: { capacityMin: 100, capacityMax: 450, mg: 100 },
    Cluster: { capacityMin: 80, capacityMax: 280, mg: 80 },
    ClassRoom: { capacityMin: 60, capacityMax: 220, mg: 60 },
    Boardroom: { capacityMin: 20, capacityMax: 80, mg: 40 },
  },
};

const fullstackEnquiry: Enquiry = {
  id: 'enq-kochi-01',
  refNo: '26110099',
  enquiryDate: '2026-11-19',
  guestName: 'Meera Menon',
  companyName: 'Backwater Maritime Pvt Ltd',
  guestMobileMain: '9847012345',
  email: 'meera@backwatermaritime.in',
  businessSource: 'Sales Team',
  accountHandler: 'Priya Sharma',
  eventDate: '2026-12-18',
  eventType: 'Annual Gala Dinner',
  boardToRead: 'Backwater Maritime Annual Gala',
  hallId: 'hall-kochi-1',
  hallName: 'Malabar Grand Ballroom',
  seatingArrangement: 'Cluster',
  gPax: 150,
  expPax: 165,
  session: '17:00-23:00',
  menu: 'Veg',
  rateBillingType: 'F&B Fullstack',
  quotedBaseRate: 2000,
  taxRatePercent: 5,
  finalBillValue: 315000,
  inclusions: ['Welcome Drinks', 'Stage & Podium', 'Basic Sound System'],
  banquetMenuSpec: {
    presetId: 'preset-royal',
    presetName: 'Royal Kerala Gala',
    categories: [
      {
        id: 'cat-1',
        categoryName: 'Welcome Drinks',
        items: [
          { id: 'i-1', name: 'Tender Coconut Cooler', dietary: 'Veg' },
          { id: 'i-2', name: 'Spiced Guava Fizz', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-2',
        categoryName: 'Main Course',
        items: [
          { id: 'i-3', name: 'Malabar Chicken Biryani', dietary: 'Non-Veg' },
          { id: 'i-4', name: 'Paneer Pepper Roast', dietary: 'Veg' },
        ],
      },
    ],
  },
  remarks: 'VIP table near stage for MD and family.',
  status: 'Confirmed',
  finalStatus: 'Confirmed',
  createdAt: '2026-11-19T10:00:00Z',
  updatedAt: '2026-11-19T10:00:00Z',
  createdBy: 'priya',
  updatedBy: 'priya',
};

const hallRentalEnquiry: Enquiry = {
  ...fullstackEnquiry,
  id: 'enq-kochi-02',
  refNo: '26110100',
  rateBillingType: 'Hall Rental',
  hallRent: 120000,
  quotedBaseRate: 120000,
  taxRatePercent: 18,
  banquetMenuSpec: undefined,
  menu: '',
};

const sampleReceipt: PaymentReceipt = {
  id: 'rcpt-1',
  receiptNo: 'RCPT-KL01-0042',
  enquiryId: fullstackEnquiry.id,
  enquiryRefNo: fullstackEnquiry.refNo,
  guestName: fullstackEnquiry.guestName,
  companyName: fullstackEnquiry.companyName,
  amount: 100000,
  settlementMode: 'Direct Bank Transfer (NEFT/RTGS)',
  transactionRef: 'UTR9988776655',
  paymentType: 'Advance',
  receivedBy: 'Priya Sharma',
  timestamp: '2026-11-20T09:30:00Z',
  notes: 'Initial booking advance verified by Accounts.',
};

const sampleInvoice: TaxInvoice = {
  id: 'inv-1',
  invoiceNo: 'INV-KL01-26110099',
  invoiceType: 'Tax Invoice',
  enquiryId: fullstackEnquiry.id,
  enquiryRefNo: fullstackEnquiry.refNo,
  guestName: fullstackEnquiry.guestName,
  companyName: fullstackEnquiry.companyName,
  billingAddress: 'Marine Drive, Kochi',
  gstin: '32AABCB1234F1Z2',
  invoiceDate: '2026-12-18',
  dueDate: '2026-12-25',
  subtotal: 300000,
  cgstRate: 2.5,
  cgstAmount: 7500,
  sgstRate: 2.5,
  sgstAmount: 7500,
  totalAmount: 315000,
  advanceAdjusted: 100000,
  netPayable: 215000,
  status: 'Issued',
  generatedBy: 'Arun Kumar',
  lineItems: [
    {
      id: 'li-1',
      description: 'Malabar Grand Ballroom - F&B Fullstack Buffet (150 Pax)',
      sacCode: '996331',
      quantity: 150,
      rate: 2000,
      amount: 300000,
    },
  ],
};

test('formatPdfINR and sanitizePdfText produce clean ASCII strings safe for jsPDF WinAnsi fonts', () => {
  assert.equal(formatPdfINR(315000), 'Rs. 3,15,000');
  assert.equal(formatPdfINR(0), 'Rs. 0');
  assert.equal(formatPdfINR(-5000), '-Rs. 5,000');
  assert.equal(sanitizePdfText('₹3,15,000 — “VIP” • Café'), 'Rs. 3,15,000 - "VIP" | Cafe');
});

test('resolvePropertyHeader always prioritizes active HotelUnit and never leaks The Residency Towers to other properties', () => {
  const kochiHeader = resolvePropertyHeader(kochiUnit, staleLegacyQuotationSettings);
  assert.equal(kochiHeader.propertyName, 'The Grand Palace Kochi');
  assert.equal(kochiHeader.gstin, '32AABCG9876K1Z4');
  assert.equal(kochiHeader.unitCode, 'KL01');

  const hqHeader = resolvePropertyHeader(corporateHqUnit, staleLegacyQuotationSettings);
  assert.equal(hqHeader.propertyName, 'VenuQ Corporate HQ');
  assert.notEqual(hqHeader.propertyName, 'The Residency Towers');
});

test('All 6 PDF generators succeed with zero errors and embed the active property name (never The Residency Towers)', () => {
  const proformaFullstack = generateProformaInvoicePdf(
    fullstackEnquiry,
    kochiUnit,
    kochiProformaSettings,
    { download: false }
  );
  const proformaRaw = proformaFullstack.doc.output();
  assert.match(proformaFullstack.filename, /^Proforma_KL01_26110099\.pdf$/);
  assert.ok(proformaRaw.includes('THE GRAND PALACE KOCHI'));
  assert.ok(proformaRaw.includes('32AABCG9876K1Z4'));
  assert.ok(proformaRaw.includes('Federal Bank Ltd'));
  assert.ok(proformaRaw.includes('Malabar Chicken Biryani'));
  assert.equal(proformaRaw.includes('THE RESIDENCY TOWERS'), false);

  const proformaHallOnly = generateProformaInvoicePdf(
    hallRentalEnquiry,
    corporateHqUnit,
    kochiProformaSettings,
    { download: false }
  );
  const hallRaw = proformaHallOnly.doc.output();
  assert.ok(hallRaw.includes('VENUQ CORPORATE HQ'));
  assert.equal(hallRaw.includes('Banquet Menu Specification'), false);
  assert.equal(hallRaw.includes('THE RESIDENCY TOWERS'), false);

  const summary = generateEnquirySummaryPdf(fullstackEnquiry, kochiUnit, { download: false });
  const summaryRaw = summary.doc.output();
  assert.match(summary.filename, /^EnquirySummary_KL01_26110099\.pdf$/);
  assert.ok(summaryRaw.includes('THE GRAND PALACE KOCHI'));
  assert.equal(summaryRaw.includes('THE RESIDENCY TOWERS'), false);

  const taxInvoice = generateFinalTaxInvoicePdf(
    fullstackEnquiry,
    sampleInvoice,
    kochiUnit,
    kochiProformaSettings,
    { download: false }
  );
  const invRaw = taxInvoice.doc.output();
  assert.match(taxInvoice.filename, /^TaxInvoice_INV-KL01-26110099\.pdf$/);
  assert.ok(invRaw.includes('THE GRAND PALACE KOCHI'));
  assert.ok(invRaw.includes('32AABCG9876K1Z4'));
  assert.equal(invRaw.includes('THE RESIDENCY TOWERS'), false);

  const receiptPdf = generatePaymentReceiptPdf(sampleReceipt, fullstackEnquiry, kochiUnit, {
    download: false,
  });
  const receiptRaw = receiptPdf.doc.output();
  assert.match(receiptPdf.filename, /^Receipt_RCPT-KL01-0042\.pdf$/);
  assert.ok(receiptRaw.includes('THE GRAND PALACE KOCHI'));
  assert.equal(receiptRaw.includes('THE RESIDENCY TOWERS'), false);

  const fpPdf = generateBEOPdf(fullstackEnquiry, sampleVenue, staleLegacyQuotationSettings, {
    download: false,
    activeUnit: kochiUnit,
    canViewConfidential: true,
  });
  const fpRaw = fpPdf.doc.output();
  assert.ok(fpRaw.includes('THE GRAND PALACE KOCHI'));
  assert.ok(fpRaw.includes('Tender Coconut Cooler'));
  assert.equal(fpRaw.includes('THE RESIDENCY TOWERS'), false);

  const fpRedacted = generateBEOPdf(fullstackEnquiry, sampleVenue, staleLegacyQuotationSettings, {
    download: false,
    activeUnit: kochiUnit,
    canViewConfidential: false,
  });
  const fpRedactedRaw = fpRedacted.doc.output();
  assert.ok(fpRedactedRaw.includes('REDACTED'));
  assert.equal(fpRedactedRaw.includes('9847012345'), false);

  const quotePdf = generateBanquetQuotationPdf(
    fullstackEnquiry,
    sampleVenue,
    staleLegacyQuotationSettings,
    { download: false, activeUnit: kochiUnit }
  );
  const quoteRaw = quotePdf.doc.output();
  assert.ok(quoteRaw.includes('THE GRAND PALACE KOCHI'));
  assert.equal(quoteRaw.includes('THE RESIDENCY TOWERS'), false);
});
