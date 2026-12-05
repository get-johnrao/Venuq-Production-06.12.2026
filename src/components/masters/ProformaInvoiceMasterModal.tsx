import React, { useState, useEffect } from 'react';
import {
  FileText,
  X,
  CheckCircle2,
  Building,
  CreditCard,
  QrCode,
  Calendar,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  Save,
} from 'lucide-react';
import { useBEMS } from '../../context/BEMSContext';
import { ProformaInvoiceSettings } from '../../types';
import { MasterNavigationBar } from './MasterNavigationBar';

interface ProformaInvoiceMasterModalProps {
  onClose: () => void;
  onSelectTab?: (tab: string) => void;
}

export const ProformaInvoiceMasterModal: React.FC<ProformaInvoiceMasterModalProps> = ({
  onClose,
  onSelectTab,
}) => {
  const { proformaSettings, updateProformaSettings, activeUnit, canEditMasters } = useBEMS();

  const [formData, setFormData] = useState<ProformaInvoiceSettings>({
    seriesPrefix: proformaSettings?.seriesPrefix || `PI-${activeUnit.code}-`,
    defaultPaymentTerms: proformaSettings?.defaultPaymentTerms || '30% Advance on Booking Confirmation, 70% Final Settlement 3 Days Prior to Function Date',
    bankName: proformaSettings?.bankName || 'HDFC Bank Ltd',
    accountNumber: proformaSettings?.accountNumber || '50200084729183',
    ifscCode: proformaSettings?.ifscCode || 'HDFC0000004',
    branch: proformaSettings?.branch || (activeUnit.city ? `${activeUnit.city} Main Branch` : 'Main City Branch'),
    upiVpa: proformaSettings?.upiVpa || `banquets.${activeUnit.code.toLowerCase()}@hdfcbank`,
    legalClauses: proformaSettings?.legalClauses || '1. This Proforma Invoice is an official commercial estimate and valid for 7 days from generation.\n2. Function hall dates are secured strictly upon receipt of advance deposit.\n3. Statutory GST rates apply as prevailing on the date of final billing.',
    validityDays: proformaSettings?.validityDays || 7,
  });

  useEffect(() => {
    setFormData({
      seriesPrefix: proformaSettings?.seriesPrefix || `PI-${activeUnit.code}-`,
      defaultPaymentTerms: proformaSettings?.defaultPaymentTerms || '30% Advance on Booking Confirmation, 70% Final Settlement 3 Days Prior to Function Date',
      bankName: proformaSettings?.bankName || 'HDFC Bank Ltd',
      accountNumber: proformaSettings?.accountNumber || '50200084729183',
      ifscCode: proformaSettings?.ifscCode || 'HDFC0000004',
      branch: proformaSettings?.branch || (activeUnit.city ? `${activeUnit.city} Main Branch` : 'Main City Branch'),
      upiVpa: proformaSettings?.upiVpa || `banquets.${activeUnit.code.toLowerCase()}@hdfcbank`,
      legalClauses: proformaSettings?.legalClauses || '1. This Proforma Invoice is an official commercial estimate and valid for 7 days from generation.\n2. Function hall dates are secured strictly upon receipt of advance deposit.\n3. Statutory GST rates apply as prevailing on the date of final billing.',
      validityDays: proformaSettings?.validityDays || 7,
    });
  }, [activeUnit.code, activeUnit.city, proformaSettings]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMasters) return;
    updateProformaSettings(formData);
    setToastMessage('Proforma Invoice Master configuration saved successfully!');
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-800 via-teal-900 to-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-wider font-mono text-teal-300 font-bold">
                  {activeUnit.name} ({activeUnit.code})
                </span>
                <span className="text-white/40">·</span>
                <span className="text-xs text-teal-200 font-medium">Billing Master Control</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Proforma Invoice Master Configuration
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Master Navigation Bar */}
        <MasterNavigationBar activeTab="proformaSettings" onSelectTab={onSelectTab} />

        {/* Scrollable Form */}
        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-slate-700">
          <fieldset disabled={!canEditMasters} className="space-y-6 disabled:opacity-90">
          
          {toastMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-semibold animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {toastMessage}
            </div>
          )}

          {/* Scope notice */}
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex items-start gap-3 text-xs text-sky-950">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block mb-0.5">Commercial Estimation & Pre-Billing Authority:</span>
              <p className="text-slate-600 leading-relaxed">
                Proforma Invoices serve as legally distinct pre-billing documents sent to prospective guests before final settlement. Per system directive, users can generate Proforma Invoices anytime across the pipeline without requiring an advance deposit token upfront.
              </p>
            </div>
          </div>

          {/* Section 1: Series & Validity */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-700" />
              1. Document Series & Validity Period
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Proforma Sequence Prefix
                </label>
                <input
                  type="text"
                  required
                  value={formData.seriesPrefix}
                  onChange={e => setFormData({ ...formData, seriesPrefix: e.target.value })}
                  placeholder="e.g. PI-2026- or PRO-TN01-"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Generated document format: <code className="text-teal-700">{formData.seriesPrefix}0001</code>
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Offer Validity (Days)
                </label>
                <select
                  value={formData.validityDays}
                  onChange={e => setFormData({ ...formData, validityDays: Number(e.target.value) })}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-semibold text-slate-900"
                >
                  <option value={3}>3 Days from generation</option>
                  <option value={7}>7 Days from generation (Standard)</option>
                  <option value={14}>14 Days from generation</option>
                  <option value={30}>30 Days from generation</option>
                </select>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Lapse date displayed on guest printout
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: Bank Remittance Details */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <Building className="w-4 h-4 text-teal-700" />
              2. Hotel Bank Remittance Details (Printed on Proforma)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={e => setFormData({ ...formData, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank Ltd"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number</label>
                <input
                  type="text"
                  value={formData.accountNumber}
                  onChange={e => setFormData({ ...formData, accountNumber: e.target.value })}
                  placeholder="e.g. 50200084729183"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC / NEFT Code</label>
                <input
                  type="text"
                  value={formData.ifscCode}
                  onChange={e => setFormData({ ...formData, ifscCode: e.target.value })}
                  placeholder="e.g. HDFC0000004"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Branch</label>
                <input
                  type="text"
                  value={formData.branch}
                  onChange={e => setFormData({ ...formData, branch: e.target.value })}
                  placeholder="e.g. Main City Branch"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Official UPI VPA ID</label>
                <input
                  type="text"
                  value={formData.upiVpa}
                  onChange={e => setFormData({ ...formData, upiVpa: e.target.value })}
                  placeholder={`e.g. banquets.${activeUnit.code.toLowerCase()}@hdfcbank`}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Terms & Legal Clauses */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-teal-700" />
              3. Payment Schedule & Legal Clauses
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Standard Payment Terms Clause
              </label>
              <textarea
                rows={2}
                value={formData.defaultPaymentTerms}
                onChange={e => setFormData({ ...formData, defaultPaymentTerms: e.target.value })}
                placeholder="e.g. 30% Advance on Confirmation, 70% Final Settlement 3 days prior"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Legal & Commercial Terms
              </label>
              <textarea
                rows={3}
                value={formData.legalClauses}
                onChange={e => setFormData({ ...formData, legalClauses: e.target.value })}
                placeholder="Enter itemized terms and conditions"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Section 4: Live Layout Preview */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Proforma Header &amp; Remittance Preview ({activeUnit.name})
            </span>
            <div className="bg-white border border-slate-300 rounded-lg p-3 text-xs space-y-2.5">
              <div className="pb-2 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="font-bold text-slate-900 block">{activeUnit.name}</span>
                  <span className="text-[11px] text-slate-500">{activeUnit.address}</span>
                </div>
                {activeUnit.gstin && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    GSTIN: {activeUnit.gstin}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] text-slate-500 block">Bank Name</span>
                  <span className="font-bold text-slate-900">{formData.bankName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Account Number</span>
                  <span className="font-bold font-mono text-slate-900">{formData.accountNumber}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">IFSC Code</span>
                  <span className="font-bold font-mono text-slate-900">{formData.ifscCode}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Branch</span>
                  <span className="font-semibold text-slate-800">{formData.branch}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">UPI Remittance VPA</span>
                  <span className="font-bold font-mono text-teal-800">{formData.upiVpa}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Series Format</span>
                  <span className="font-bold font-mono text-indigo-700">{formData.seriesPrefix}26110001</span>
                </div>
              </div>
            </div>
          </div>

          </fieldset>

          {/* Form Actions */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              {canEditMasters ? 'Cancel' : 'Close'}
            </button>
            {canEditMasters && (
              <button
                type="submit"
                className="px-5 py-2 bg-teal-800 hover:bg-teal-900 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Proforma Master
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
