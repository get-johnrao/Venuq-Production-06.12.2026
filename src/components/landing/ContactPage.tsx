import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import {
  DemoLeadFormData,
  buildDemoWhatsAppUrl,
  validateDemoLeadForm,
} from '../../utils/landingPricing';
import {
  CALL_PHONE_DISPLAY,
  CALL_PHONE_HREF,
  WHATSAPP_DISPLAY,
} from './VenuqLandingSite';

const ROLE_OPTIONS = [
  'Owner / MD',
  'General Manager',
  'Banquet / Sales Manager',
  'Accounts / Admin',
  'Other',
];

const PROPERTY_TYPE_OPTIONS = [
  'Marriage / Kalyana Mandapam (1 Hall)',
  'Multi-Hall Banquet Venue (2–4 Halls)',
  'Hotel / Resort with Banquets',
  'Convention Center / Multi-Property Group',
];

const CHALLENGE_OPTIONS = [
  'Preventing Double Bookings',
  'Faster Quotes & Follow-Ups',
  'Advance & Cash/UPI Audit Control',
  'Standardizing SOPs & FPs',
  'Full HotQube Consulting + Software',
];

const CALLBACK_SLOTS = [
  'Morning (11:00 AM – 1:00 PM)',
  'Afternoon (3:00 PM – 5:00 PM)',
  'Evening (6:00 PM – 8:00 PM)',
];

export const ContactPage: React.FC = () => {
  const [form, setForm] = useState<DemoLeadFormData>({
    fullName: '',
    role: '',
    mobile: '+91 ',
    venueName: '',
    cityLocality: '',
    propertyType: '',
    challenges: [],
    callbackSlot: CALLBACK_SLOTS[0],
  });

  const [errors, setErrors] = useState<
    Partial<Record<'fullName' | 'role' | 'mobile' | 'venueName' | 'cityLocality', string>>
  >({});
  const [submittedLead, setSubmittedLead] = useState<DemoLeadFormData | null>(null);

  const toggleChallenge = (label: string) => {
    setForm((prev) => ({
      ...prev,
      challenges: prev.challenges.includes(label)
        ? prev.challenges.filter((c) => c !== label)
        : [...prev.challenges, label],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateDemoLeadForm(form);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setSubmittedLead({
      ...form,
      mobile: validation.normalizedDigits,
    });
  };

  return (
    <div className="bg-[#f8fafc] py-7 lg:py-9">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Direct Contact Info (Clean — No Redundant Call/WhatsApp Button Clutter) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-1.5">
            <p className="text-[14px] font-bold text-teal-700">
              Contact &amp; Live Demo · 24 × 7 Helpline
            </p>
            <h1
              className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-950 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Book a Live VenuQ Venue Management Software Demo
            </h1>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <div className="text-[14px] font-bold text-teal-700">HotQube Hospitality Consultancy</div>
              <p className="text-[15px] text-slate-700">
                Founder &amp; Managing Director: <strong className="text-slate-950">John Immanuel Rao</strong>
              </p>
            </div>

            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-teal-700 shrink-0 mt-1" />
                <div>
                  <div className="text-[13px] font-bold text-slate-500">
                    Call for Onboarding, Demo &amp; 24 × 7 Support
                  </div>
                  <a
                    href={CALL_PHONE_HREF}
                    className="block font-mono text-[21px] font-extrabold text-slate-950 hover:text-teal-700 mt-0.5"
                  >
                    {CALL_PHONE_DISPLAY}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                <MapPin className="w-5 h-5 text-teal-700 shrink-0 mt-1" />
                <div>
                  <div className="text-[13px] font-bold text-slate-500">Corporate Office Address</div>
                  <p className="text-[15px] text-slate-700 leading-relaxed mt-0.5">
                    No. 51, Krishna Nagar 3rd Street, Moovarsampet, Madipakkam, Chennai, Tamil Nadu
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-950 text-slate-100 rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-400 text-[14px] font-bold">
              <Cloud className="w-5 h-5" />
              <span>Business-Owner Cloud Ownership Guarantee</span>
            </div>
            <p className="text-[15px] text-slate-300 leading-relaxed">
              100% of your property&apos;s data stays inside cloud storage owned by your business — backed
              by on-site training, SOP improvement, and Free Monthly Quality Audits.
            </p>
          </div>
        </div>

        {/* Right Column: Compact Validated Demo Form */}
        <div className="lg:col-span-7">
          {submittedLead ? (
            <div
              data-testid="demo-confirmation-card"
              className="bg-white border border-teal-200 rounded-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-teal-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-[21px] font-extrabold text-slate-950">
                    Demo Request Received for {submittedLead.venueName}
                  </h2>
                  <p className="text-[16px] text-slate-700 leading-relaxed">
                    Thank you, <strong>{submittedLead.fullName}</strong> ({submittedLead.role}). Our team
                    will call <span className="font-mono font-bold text-slate-950">{submittedLead.mobile}</span>{' '}
                    for your venue in <strong>{submittedLead.cityLocality}</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#f8fafc] border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-2 text-[14px] font-bold text-slate-800">
                  <Clock className="w-4 h-4 text-teal-700" />
                  <span>Preferred 15-Minute Callback Window</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {CALLBACK_SLOTS.map((slot) => {
                    const active = submittedLead.callbackSlot === slot;
                    const match = slot.match(/^([^(]+)\(([^)]+)\)$/);
                    const period = match ? match[1].trim() : slot;
                    const windowText = match ? match[2].trim() : '';
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() =>
                          setSubmittedLead((prev) => (prev ? { ...prev, callbackSlot: slot } : prev))
                        }
                        className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        <div className="text-[14px] font-bold leading-tight">{period}</div>
                        {windowText && (
                          <div
                            className={`text-[12px] font-mono tabular-nums whitespace-nowrap mt-0.5 ${
                              active ? 'text-teal-100' : 'text-slate-500'
                            }`}
                          >
                            {windowText}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={buildDemoWhatsAppUrl(submittedLead)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[15px] font-bold inline-flex items-center gap-2"
                >
                  <span>Send Details via WhatsApp ({WHATSAPP_DISPLAY})</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmittedLead(null)}
                  className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-[15px] font-bold cursor-pointer"
                >
                  Edit
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-4"
            >
              <div>
                <h2 className="text-[21px] font-extrabold text-slate-950">Request a 15-Minute Live Demo</h2>
                <p className="text-[14px] text-slate-600 mt-0.5">
                  Or call <strong className="font-mono text-slate-900">{CALL_PHONE_DISPLAY}</strong> directly for immediate assistance.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="demo-full-name" className="block text-[14px] font-bold text-slate-800">
                    Full Name *
                  </label>
                  <input
                    id="demo-full-name"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="e.g. Karthik Sundaram"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-[15px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 ${
                      errors.fullName ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {errors.fullName && (
                    <p className="text-[13px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errors.fullName}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="demo-role" className="block text-[14px] font-bold text-slate-800">
                    Role / Designation *
                  </label>
                  <select
                    id="demo-role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-[15px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 ${
                      errors.role ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  >
                    <option value="">Select your role...</option>
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {errors.role && (
                    <p className="text-[13px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errors.role}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="demo-mobile" className="block text-[14px] font-bold text-slate-800">
                    Mobile / WhatsApp Number *
                  </label>
                  <input
                    id="demo-mobile"
                    type="tel"
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    placeholder="+91 98400 12345"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-[15px] font-mono text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 ${
                      errors.mobile ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {errors.mobile && (
                    <p className="text-[13px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errors.mobile}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="demo-venue" className="block text-[14px] font-bold text-slate-800">
                    Venue / Property Name *
                  </label>
                  <input
                    id="demo-venue"
                    type="text"
                    value={form.venueName}
                    onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                    placeholder="e.g. Lotus Mahal & Convention Hall"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-[15px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 ${
                      errors.venueName ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {errors.venueName && (
                    <p className="text-[13px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errors.venueName}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="demo-city" className="block text-[14px] font-bold text-slate-800">
                    City &amp; Locality *
                  </label>
                  <input
                    id="demo-city"
                    type="text"
                    value={form.cityLocality}
                    onChange={(e) => setForm({ ...form, cityLocality: e.target.value })}
                    placeholder="e.g. Velachery, Chennai"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-[15px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 ${
                      errors.cityLocality ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {errors.cityLocality && (
                    <p className="text-[13px] text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errors.cityLocality}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="demo-property-type" className="block text-[14px] font-bold text-slate-800">
                    Property Scale (Optional)
                  </label>
                  <select
                    id="demo-property-type"
                    value={form.propertyType}
                    onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-[15px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  >
                    <option value="">Select venue scale...</option>
                    {PROPERTY_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-[14px] font-bold text-slate-800">
                  Key Focus Areas (Optional)
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHALLENGE_OPTIONS.map((challenge) => {
                    const checked = form.challenges.includes(challenge);
                    return (
                      <label
                        key={challenge}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-[14px] cursor-pointer transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-500 text-teal-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChallenge(challenge)}
                          className="accent-teal-700 w-4 h-4 shrink-0"
                        />
                        <span>{challenge}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="pt-1">
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Schedule My 15-Minute Demo</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
