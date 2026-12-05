export type FaqCategory =
  | 'operations'
  | 'billing'
  | 'cloud'
  | 'hotqube';

export interface FaqItem {
  id: string;
  number: number;
  category: FaqCategory;
  question: string;
  answer: string;
  hotqubePromoted: boolean;
  hotqubeLinkLabel?: string;
}

export const HOTQUBE_URL = 'https://www.hotqubehospitality.com';
export const HOTQUBE_DISPLAY_DOMAIN = 'www.HotqubeHospitality.com';

export const FAQ_CATEGORIES: Array<{ id: 'all' | FaqCategory; label: string }> = [
  { id: 'all', label: 'All FAQs' },
  { id: 'operations', label: 'Hall Booking & Operations' },
  { id: 'billing', label: 'Billing, FP & Audit Control' },
  { id: 'cloud', label: 'Cloud Ownership & Security' },
  { id: 'hotqube', label: 'HotQube Hospitality Consultancy' },
];

export const VENUQ_FAQS: FaqItem[] = [
  // --- Category 1: Hall Booking & Operations (8 FAQs) ---
  {
    id: 'faq-01',
    number: 1,
    category: 'operations',
    question: 'What is VenuQ Smart Venue Management Software and who is it built for?',
    answer:
      'VenuQ is a dedicated banquet and event venue operating system built specifically for marriage halls (kalyana mandapams), convention centres, hotel banquet wings, resorts, and multi-hall event venues. It unifies 24-hour hall scheduling, structured enquiry intake, Proforma quotations, advance verification, Function Prospectus publishing, and final GST settlement in one platform.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-02',
    number: 2,
    category: 'operations',
    question: 'How does VenuQ completely eliminate double bookings across banquet halls and partitions?',
    answer:
      'Every enquiry and confirmed event is mapped on a live 24-Hour Hall & Partition Timeline that tracks parent ballrooms, divisible hall partitions, setup buffer hours, and maintenance blocks. Before any sales executive quotes a slot, VenuQ highlights exact hour-by-hour conflicts so two teams can never promise the same hall or overlapping partition window.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-03',
    number: 3,
    category: 'operations',
    question: 'Does VenuQ support a Muhurtham and auspicious date calendar for Indian weddings?',
    answer:
      'Yes. VenuQ includes a built-in Monthly Muhurtham Calendar that badges peak auspicious wedding dates directly inside the monthly booking grid. Venue owners and sales heads can spot high-demand Muhurtham dates months in advance, enforce Minimum Guarantee thresholds, and maximize yield on peak days.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-04',
    number: 4,
    category: 'operations',
    question: 'How does the 3-Step Event Enquiry intake prevent incomplete bookings?',
    answer:
      'Instead of scattered sticky notes or WhatsApp threads, VenuQ guides staff through a disciplined 3-step intake: Client & Venue details (including hall, seating layout, and Guaranteed Pax), Menu, Rates & Add-ons (with live subtotal and GST calculation), and Communications & Follow-Up logs. Every enquiry gets a unique reference number and an assigned booking owner.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-05',
    number: 5,
    category: 'operations',
    question: 'How do Minimum Guarantee (MG) Pax and Expected Pax guardrails work?',
    answer:
      'Each hall and seating layout (Theatre, Cluster, Banquet, Classroom, Reception) carries configurable Minimum Guarantee (MG) thresholds in VenuQ. When an executive enters Guaranteed Pax below the hall guardrail, the system flags it immediately while automatically computing suggested Expected Pax buffers so kitchen and service teams prepare accurately.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-06',
    number: 6,
    category: 'operations',
    question: 'How does VenuQ stop sales staff from forgetting client callbacks and expiring quotes?',
    answer:
      'The Executive Dashboard features an Action Priority Desk that surfaces overdue client callbacks and quotations expiring within 48 hours in real time. Managers can monitor SLA adherence across every booking owner and inspect the exact follow-up trail for every active enquiry.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-07',
    number: 7,
    category: 'operations',
    question: 'Can VenuQ manage multi-hall properties, lawns, boardrooms, and hotel groups together?',
    answer:
      'Yes. Whether you operate a single marriage hall, a 3-hall banquet complex, or a multi-city hotel group with ballrooms, open lawns, and executive boardrooms, VenuQ isolates each property via its own Property Unit Code while allowing group management to audit portfolio-wide occupancy and revenue.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-08',
    number: 8,
    category: 'operations',
    question: 'Can we share hall photos, seating capacities, and venue brochures during enquiries?',
    answer:
      'Yes. VenuQ includes a Venue Brochure Master where your team stores hall dimensions, square footage, seating capacities, and high-resolution hall galleries. Sales staff can review and share accurate hall details directly during client consultations and quotation stages.',
    hotqubePromoted: false,
  },

  // --- Category 2: Billing, Function Prospectus & Audit Control (7 FAQs) ---
  {
    id: 'faq-09',
    number: 9,
    category: 'billing',
    question: 'How quickly can our team generate and send a branded Proforma Invoice (PI)?',
    answer:
      'Once an enquiry is saved, VenuQ generates a versioned, itemized Proforma Invoice PDF with your property logo, hall tariff, per-pax menu package, AV/decor add-ons, and automatic GST breakdown in one click. Staff can share it immediately with guests via WhatsApp or Email.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-10',
    number: 10,
    category: 'billing',
    question: 'How does VenuQ prevent unverified verbal bookings and cash leakage?',
    answer:
      'In VenuQ, an enquiry remains strictly Tentative until an advance deposit is recorded with payment mode (Cash, UPI, Card, NEFT/RTGS, Cheque) and verified by the Accounts desk. Once verified, the receipt locks into the ledger and the hall slot upgrades to Confirmed—eliminating phantom holds and unaccounted cash.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-11',
    number: 11,
    category: 'billing',
    question: 'What is a Hard-Locked Function Prospectus (FP) and why is it critical for events?',
    answer:
      'A Function Prospectus (FP) is the official operational instruction sheet distributed to Kitchen, Service, Housekeeping, Engineering/AV, and Security. In VenuQ, once an FP is published, it hard-locks course-wise menus, timings, seating layout, and auxiliary rooms so last-minute unapproved verbal changes cannot cause event-day chaos.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-12',
    number: 12,
    category: 'billing',
    question: 'Do Kitchen, Housekeeping, and Engineering staff see confidential tariffs on the Function Prospectus?',
    answer:
      'No. VenuQ enforces automatic commercial redaction on operational Function Prospectuses. Kitchen, Service, Housekeeping, and Engineering teams see complete menus, headcount buffers, timings, and technical setups, while negotiated rates, discounts, and private guest commercial details stay strictly restricted to authorized management and accounts.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-13',
    number: 13,
    category: 'billing',
    question: 'What happens if a client requests a genuine last-minute change after the Function Prospectus is locked?',
    answer:
      'Post-publish amendments require a controlled Unit Admin Unlock with a logged reason. Every revision increments the Function Prospectus version and notifies authorised operational users, creating a transparent audit trail with zero finger-pointing.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-14',
    number: 14,
    category: 'billing',
    question: 'How does VenuQ handle Cashier Shift reconciliation, Night Audits, and Final Settlement?',
    answer:
      'The Cashier & Shift Desk separates Cash Counter collections from UPI, Card, and Bank Transfers in real time for daily Shift Audits and Night Audits. After a function finishes, staff reconcile actual pax served, extra plates, and add-on charges, settle the balance, and generate a clean Final Tax Invoice with a preserved 4-stage document reprint trail.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-15',
    number: 15,
    category: 'billing',
    question: 'What business intelligence reports are available for venue owners and GMs?',
    answer:
      'VenuQ provides executive Banquet BI dashboards covering Open Pipeline, Confirmed Bookings, Month-to-Date Billed Revenue, Lead Conversion Ratios, Booking Owner performance, Lost Business reasons, and Hall Utilization analytics—all filterable by date range and exportable for board reviews.',
    hotqubePromoted: false,
  },

  // --- Category 3: Cloud Ownership & Security (5 FAQs) ---
  {
    id: 'faq-16',
    number: 16,
    category: 'cloud',
    question: 'Who owns the client database and financial records stored in VenuQ?',
    answer:
      'The Business Owner retains 100% ownership. All enquiries, guest contacts, negotiated tariffs, advance ledgers, and GST invoices are stored safely inside cloud storage belonging to the Business Owner itself—never co-mingled on a shared third-party server and never held hostage by vendor lock-in.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-17',
    number: 17,
    category: 'cloud',
    question: 'Can we export our booking history, client contacts, and ledgers anytime?',
    answer:
      'Yes. Because your operational data resides in your own dedicated business cloud, authorized owners and accounts heads can export structured reports and ledgers to Excel or CSV anytime for statutory accounting, GST filing, or internal audits.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-18',
    number: 18,
    category: 'cloud',
    question: 'How does VenuQ protect sensitive venue data from unauthorized staff access?',
    answer:
      'Access is governed by a strict Property Unit Code + Username + Password login paired with 5-tier role-based access control (RBAC). Owners decide exactly who can view revenue reports, approve discounts, verify cash advances, unlock published Function Prospectuses, or edit the 18 ERP Masters.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-19',
    number: 19,
    category: 'cloud',
    question: 'Does VenuQ work on mobile phones and tablets as well as front-desk desktops?',
    answer:
      'Yes. VenuQ is built as an installable Progressive Web App (PWA) that runs smoothly on desktop browsers, tablets, and Android or iOS smartphones. Owners can review live pipeline and shift collections on the move, while banquet captains inspect hall schedules directly from the floor.',
    hotqubePromoted: false,
  },
  {
    id: 'faq-20',
    number: 20,
    category: 'cloud',
    question: 'How do we get started or book a live demonstration of VenuQ for our property?',
    answer:
      'Simply call or WhatsApp our 24×7 hospitality onboarding desk at +91 82497 70898 or submit the 15-minute live demo form on our Contact page. Our team will walk you through your exact hall configuration, migration roadmap, and tailored onboarding plan.',
    hotqubePromoted: false,
  },

  // --- Category 4: HotQube Hospitality Consultancy (12 FAQs promoting www.HotqubeHospitality.com) ---
  {
    id: 'faq-21',
    number: 21,
    category: 'hotqube',
    question: 'Who created VenuQ and what services does HotQube Hospitality Consultancy offer?',
    answer:
      'VenuQ is powered by HotQube Hospitality Consultancy (www.HotqubeHospitality.com), a specialized hospitality advisory and operational excellence firm led by seasoned hoteliers. Beyond VenuQ software, HotQube partners with hotels, resorts, marriage halls, and convention centres for pre-opening setups, revenue management, SOP engineering, staff training, and end-to-end operational turnarounds.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Explore HotQube Hospitality Consultancy at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-22',
    number: 22,
    category: 'hotqube',
    question: 'Why is venue software backed by www.HotqubeHospitality.com better than generic IT tools?',
    answer:
      'Generic software agencies rarely understand Muhurtham yield peaks, banquet Minimum Guarantee negotiations, Function Prospectus kitchen handoffs, or cashier shift audits. Because VenuQ is engineered directly by practicing hospitality consultants at www.HotqubeHospitality.com, every screen reflects real-world hotel and banquet SOPs designed to protect margins and elevate guest satisfaction.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'See our hospitality methodology at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-23',
    number: 23,
    category: 'hotqube',
    question: 'What is included in the Free Monthly Quality Audit conducted by HotQube Hospitality?',
    answer:
      'Every VenuQ property benefits from a complimentary Monthly Quality Audit conducted by hospitality specialists from www.HotqubeHospitality.com. Our auditors inspect staff readiness, enquiry response speed, follow-up quality, Proforma conversion ratios, and Function Prospectus compliance to ensure your venue consistently achieves optimal revenue turnover.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Learn about quality audits at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-24',
    number: 24,
    category: 'hotqube',
    question: 'Does HotQube Hospitality Consultancy provide on-site staff training and refresher programs?',
    answer:
      'Yes. Rather than leaving your team with recorded videos, specialists from www.HotqubeHospitality.com deliver hands-on on-site training across Sales, Front Desk, Cashier/Accounts, Kitchen, and Banquet Operations—followed by periodic refresher sessions so new hires and veteran staff operate at peak hospitality standards.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Discover staff training programs at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-25',
    number: 25,
    category: 'hotqube',
    question: 'Can www.HotqubeHospitality.com build custom Banquet & Hotel SOPs for our property?',
    answer:
      'Absolutely. HotQube Hospitality Consultancy (www.HotqubeHospitality.com) authors practical, department-wise Standard Operating Procedures covering enquiry handling, hall showcasing, advance collection controls, event execution checklists, kitchen dispatch standards, and post-event billing reconciliation—and embeds those SOPs directly into your daily VenuQ workflow.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Request custom SOP consulting at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-26',
    number: 26,
    category: 'hotqube',
    question: 'Can we hire HotQube Hospitality Consultancy for a new hotel or convention centre pre-opening?',
    answer:
      'Yes. The pre-opening advisory team at www.HotqubeHospitality.com supports promoters and property owners from blueprint review and banquet capacity planning through vendor setup, tariff architecture, team recruitment, pre-launch sales pipelines, and grand-opening readiness.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'View pre-opening advisory at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-27',
    number: 27,
    category: 'hotqube',
    question: 'How does HotQube help venue owners increase banquet conversion rates and revenue per square foot?',
    answer:
      'Consultants from www.HotqubeHospitality.com analyze your enquiry-to-confirmation funnel, lost-business patterns, seasonal Muhurtham demand, and hall utilization gaps. By tightening callback SLAs, structuring value-tiered menu packages, and enforcing MG guardrails, HotQube helps venues convert more walk-ins into high-margin confirmed events.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Explore revenue optimization at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-28',
    number: 28,
    category: 'hotqube',
    question: 'Does HotQube Hospitality Consultancy assist with F&B cost control and menu engineering?',
    answer:
      'Yes. Banquet profitability depends heavily on plate-cost discipline and portion control. Through www.HotqubeHospitality.com, our hospitality consultants help venues engineer profitable Veg and Non-Veg banquet packages, tighten kitchen indenting against Expected Pax buffers, and eliminate food-cost leakage.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Explore F&B consulting at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-29',
    number: 29,
    category: 'hotqube',
    question: 'How does HotQube help properties migrate cleanly from paper registers and Excel sheets?',
    answer:
      'Transitioning busy venues can feel daunting, so the implementation desk at www.HotqubeHospitality.com handles full onboarding migration—configuring your 18 ERP Masters (halls, partitions, seating capacities, menus, taxes, add-ons, and user roles) and digitizing active future bookings without interrupting a single live event.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'See onboarding support at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-30',
    number: 30,
    category: 'hotqube',
    question: 'Can independent marriage halls and kalyana mandapams benefit from HotQube Hospitality advisory?',
    answer:
      'Yes. Independent marriage halls and family-run mandapams gain immense value from www.HotqubeHospitality.com. HotQube brings star-hotel discipline—clear advance verification, transparent Function Prospectuses, structured client communication, and owner-controlled audit trails—tailored cleanly for single-hall and multi-hall wedding venues.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Visit www.HotqubeHospitality.com for venue advisory',
  },
  {
    id: 'faq-31',
    number: 31,
    category: 'hotqube',
    question: 'What kind of ongoing support does HotQube provide during peak wedding and Muhurtham seasons?',
    answer:
      'HotQube backs every property with 24×7 software customer support on +91 82497 70898 alongside continuous hospitality guidance from www.HotqubeHospitality.com. Whether your front desk needs rapid assistance during a back-to-back Muhurtham weekend or management wants an operational review, help is always a phone call or WhatsApp away.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Connect with HotQube at www.HotqubeHospitality.com',
  },
  {
    id: 'faq-32',
    number: 32,
    category: 'hotqube',
    question: 'How can hospitality owners connect directly with HotQube Hospitality Consultancy for a full property audit?',
    answer:
      'Venue owners, hoteliers, and managing directors can visit www.HotqubeHospitality.com directly or call +91 82497 70898 to schedule a confidential operational review with HotQube Hospitality Consultancy. Our consultants evaluate both your digital workflow readiness and on-ground service, sales, and financial controls.',
    hotqubePromoted: true,
    hotqubeLinkLabel: 'Visit www.HotqubeHospitality.com directly',
  },
];

export function buildFaqPageJsonLd(faqs: FaqItem[] = VENUQ_FAQS) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}
