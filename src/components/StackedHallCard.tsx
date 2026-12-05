import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  AdditionalMealSession,
  BanquetMenuSpecification,
  BookedHallSpec,
  EnquiryInclusionItem,
  HallConflictDetail,
  InclusionMaster,
  MealSessionTemplateMaster,
  MenuCategory,
  MenuPackageMaster,
  RateBillingType,
  SeatingArrangement,
  SecondaryHallBooking,
  VenueHall,
} from '../types';
import {
  calculateConcessionPercent,
  calculateNegotiatedRateFromConcession,
  computeHallSpecLedger,
} from '../utils/bookingMath';
import {
  CANONICAL_RATE_BILLING_TYPES,
  cloneBanquetMenuSpec,
  countBanquetMenuDishes,
  isHallRentalBillingMode,
  loadMasterMenuPreset,
  normalizeRateBillingType,
} from '../utils/banquetMenuBuilder';
import { calculateFromInclusiveRate, formatDisplayDate, formatINR } from '../utils/formatters';
import { BanquetMenuBuilder } from './BanquetMenuBuilder';

export interface StackedHallCardProps {
  hall: BookedHallSpec;
  hallIndex: number;
  allHalls: BookedHallSpec[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onUpdateHall: (updater: (prev: BookedHallSpec) => BookedHallSpec) => void;
  onRemoveHall?: () => void;
  onCopyPricingToNewHall: (source: BookedHallSpec) => void;
  onApplyPricingToExistingHall: (source: BookedHallSpec, targetHallSpecId: string) => void;
  onOpenCustomTimeModal: (hallSpecId: string, currentSession: string) => void;

  // Shared master data & permissions
  activeVenues: VenueHall[];
  allVenues: VenueHall[];
  activeSessionSlots: string[];
  activeSeatingStyles: string[];
  fnbMenuCategoryOptions: Array<{ id: string; name: string; defaultRatePerPlate: number }>;
  activeMenuPackages: MenuPackageMaster[];
  activeMealSessionTemplates: MealSessionTemplateMaster[];
  activeSecondaryPurposeOptions: Array<{
    id: string;
    label: string;
    defaultChargeBasis?: 'Hall Rent Only' | 'Complimentary';
    operationalNote?: string;
    isActive: boolean;
  }>;
  availableInclusions: InclusionMaster[];
  inclusionsMaster: InclusionMaster[];
  defaultHallRentFallback: number;
  defaultTaxRate: number;
  minTaxRate: number;
  maxTaxRate: number;
  todayStr: string;
  eventTypeLabel: string;
  isLocked: boolean;
  isPublishedMenuHardLocked: boolean;
  canAdminOverrideMenu: boolean;
  adminOverrideUnlocked: boolean;
  onToggleAdminOverrideMenu: (next: boolean) => void;
  hallConflicts: HallConflictDetail[];
  intraConflictMessages: string[];
}

export const StackedHallCard: React.FC<StackedHallCardProps> = ({
  hall,
  hallIndex,
  allHalls,
  isExpanded,
  onToggleExpand,
  onUpdateHall,
  onRemoveHall,
  onCopyPricingToNewHall,
  onApplyPricingToExistingHall,
  onOpenCustomTimeModal,
  activeVenues,
  allVenues,
  activeSessionSlots,
  activeSeatingStyles,
  fnbMenuCategoryOptions,
  activeMenuPackages,
  activeMealSessionTemplates,
  activeSecondaryPurposeOptions,
  availableInclusions,
  inclusionsMaster,
  defaultHallRentFallback,
  defaultTaxRate,
  minTaxRate,
  maxTaxRate,
  todayStr,
  eventTypeLabel,
  isLocked,
  isPublishedMenuHardLocked,
  canAdminOverrideMenu,
  adminOverrideUnlocked,
  onToggleAdminOverrideMenu,
  hallConflicts,
  intraConflictMessages,
}) => {
  const isPrimaryHall = hallIndex === 0;
  const isHallRental = isHallRentalBillingMode(hall.rateBillingType);
  const selectedVenue = useMemo(
    () => allVenues.find((v) => v.id === hall.hallId) || activeVenues[0],
    [allVenues, activeVenues, hall.hallId]
  );

  // Per-card independent UI drawer states (isolated strictly to this card)
  const [isPrimaryMenuOpen, setIsPrimaryMenuOpen] = useState<boolean>(true);
  const [expandedExtraSessionIds, setExpandedExtraSessionIds] = useState<Record<string, boolean>>({});
  const [expandedExtraSessionMenuIds, setExpandedExtraSessionMenuIds] = useState<Record<string, boolean>>({});
  const [showAuxDrawer, setShowAuxDrawer] = useState<boolean>(
    () => (hall.secondaryHalls?.length || 0) > 0
  );
  const [showInclusionsDrawer, setShowInclusionsDrawer] = useState<boolean>(false);

  // Copy Pricing header popover (used when 2+ halls exist)
  const [copyMenuOpen, setCopyMenuOpen] = useState<boolean>(false);
  const copyMenuRef = useRef<HTMLDivElement>(null);

  // Local Auxiliary Space add form state (strictly isolated to this card)
  const [auxHallId, setAuxHallId] = useState<string>('');
  const [auxPurpose, setAuxPurpose] = useState<string>(
    activeSecondaryPurposeOptions[0]?.label || 'Bridal Suite / Green Room'
  );
  const [auxChargeMode, setAuxChargeMode] = useState<'Hall Rent Only' | 'Complimentary'>(
    activeSecondaryPurposeOptions[0]?.defaultChargeBasis || 'Hall Rent Only'
  );
  const [auxRateStr, setAuxRateStr] = useState<string>('');

  // Unblocked local pax string synced to hall.gPax
  const [paxDraft, setPaxDraft] = useState<string>(String(hall.gPax || 0));
  useEffect(() => {
    const parsed = parseInt(paxDraft, 10);
    if ((Number.isFinite(parsed) ? parsed : 0) !== (hall.gPax || 0)) {
      setPaxDraft(hall.gPax > 0 ? String(hall.gPax) : '');
    }
  }, [hall.gPax]);

  useEffect(() => {
    if (!copyMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target as Node)) {
        setCopyMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCopyMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [copyMenuOpen]);

  const ledger = useMemo(
    () => computeHallSpecLedger(hall, defaultTaxRate, inclusionsMaster),
    [hall, defaultTaxRate, inclusionsMaster]
  );

  const layoutMG = useMemo(() => {
    if (!selectedVenue) return 50;
    const cfg = selectedVenue.layouts[hall.seatingArrangement as keyof typeof selectedVenue.layouts];
    return cfg?.mg || selectedVenue.defaultMg || 50;
  }, [selectedVenue, hall.seatingArrangement]);

  const resolveVenueHallTariff = (venue?: VenueHall): number => {
    if (venue?.baseRental && venue.baseRental > 0) return venue.baseRental;
    return defaultHallRentFallback || 75000;
  };

  const resolveMenuPlateTariff = (menuName: string): number => {
    const matchedOpt = fnbMenuCategoryOptions.find(
      (c) => c.name.toLowerCase() === (menuName || '').toLowerCase()
    );
    const matchedPkg = activeMenuPackages.find(
      (p) => p.category === menuName || p.name === menuName
    );
    return matchedPkg?.baseRatePerPlate ?? matchedOpt?.defaultRatePerPlate ?? 3500;
  };

  // ─── Venue & Schedule Handlers ──────────────────────────────────────────────

  const handleVenueChange = (nextHallId: string) => {
    const nextVenue = allVenues.find((v) => v.id === nextHallId);
    if (!nextVenue) return;
    onUpdateHall((prev) => {
      const nextIsHallRental = isHallRentalBillingMode(prev.rateBillingType);
      const nextPublished = nextIsHallRental ? resolveVenueHallTariff(nextVenue) : prev.publishedRate;
      const nextNet = nextIsHallRental
        ? calculateNegotiatedRateFromConcession(nextPublished, prev.discountPercent || 0)
        : prev.quotedBaseRate;
      return {
        ...prev,
        hallId: nextVenue.id,
        hallName: nextVenue.name,
        publishedRate: nextPublished,
        quotedBaseRate: nextNet,
      };
    });
  };

  const handleSessionSelectChange = (val: string) => {
    if (val === '__OPEN_CHOICE__') {
      onOpenCustomTimeModal(hall.id, hall.session);
      return;
    }
    onUpdateHall((prev) => ({
      ...prev,
      session: val,
      secondaryHalls: (prev.secondaryHalls || []).map((sh) =>
        sh.timingType !== 'custom' ? { ...sh, session: val } : sh
      ),
    }));
  };

  // ─── Commercials & Tariff Handlers ──────────────────────────────────────────

  const handleBillingTypeChange = (nextType: RateBillingType) => {
    const normalized = normalizeRateBillingType(nextType);
    const nextIsHallOnly = isHallRentalBillingMode(normalized);
    onUpdateHall((prev) => {
      if (nextIsHallOnly) {
        const pub = resolveVenueHallTariff(selectedVenue);
        return {
          ...prev,
          rateBillingType: normalized,
          isAllInclusiveRate: false,
          allInclusiveRate: undefined,
          publishedRate: pub,
          discountPercent: 0,
          quotedBaseRate: pub,
        };
      }
      const plateRate = resolveMenuPlateTariff(prev.menu || 'Veg');
      return {
        ...prev,
        rateBillingType: normalized,
        menu: prev.menu || 'Veg',
        publishedRate: plateRate,
        discountPercent: 0,
        quotedBaseRate: plateRate,
        allInclusiveRate: prev.isAllInclusiveRate
          ? Math.round(plateRate * (1 + (prev.taxRatePercent || defaultTaxRate) / 100))
          : undefined,
      };
    });
  };

  const handleMenuCategoryChange = (nextMenu: MenuCategory) => {
    const rate = resolveMenuPlateTariff(nextMenu);
    onUpdateHall((prev) => {
      const isAllInc = Boolean(prev.isAllInclusiveRate);
      return {
        ...prev,
        menu: nextMenu,
        publishedRate: rate,
        discountPercent: 0,
        quotedBaseRate: rate,
        allInclusiveRate: isAllInc
          ? Math.round(rate * (1 + (prev.taxRatePercent || defaultTaxRate) / 100))
          : undefined,
      };
    });
  };

  const handleGstChange = (nextTax: number) => {
    const cleanTax = Math.max(0, nextTax);
    onUpdateHall((prev) => {
      const updatedAux = (prev.secondaryHalls || []).map((sh) => ({
        ...sh,
        taxRatePercent: cleanTax,
      }));
      if (prev.isAllInclusiveRate && prev.allInclusiveRate && prev.allInclusiveRate > 0) {
        const { baseRate } = calculateFromInclusiveRate(prev.allInclusiveRate, cleanTax);
        return {
          ...prev,
          taxRatePercent: cleanTax,
          quotedBaseRate: baseRate,
          discountPercent: calculateConcessionPercent(prev.publishedRate, baseRate),
          secondaryHalls: updatedAux,
        };
      }
      return {
        ...prev,
        taxRatePercent: cleanTax,
        secondaryHalls: updatedAux,
      };
    });
  };

  const handleConcessionChange = (pct: number) => {
    const cleanPct = Math.max(0, Math.min(100, pct));
    onUpdateHall((prev) => {
      const nextNet = calculateNegotiatedRateFromConcession(prev.publishedRate, cleanPct);
      return {
        ...prev,
        discountPercent: cleanPct,
        quotedBaseRate: nextNet,
        allInclusiveRate: prev.isAllInclusiveRate
          ? Math.round(nextNet * (1 + (prev.taxRatePercent || defaultTaxRate) / 100))
          : prev.allInclusiveRate,
      };
    });
  };

  const handleNegotiatedRateChange = (targetRate: number) => {
    const cleanRate = Math.max(0, targetRate);
    onUpdateHall((prev) => ({
      ...prev,
      quotedBaseRate: cleanRate,
      discountPercent: calculateConcessionPercent(prev.publishedRate, cleanRate),
      allInclusiveRate: prev.isAllInclusiveRate
        ? Math.round(cleanRate * (1 + (prev.taxRatePercent || defaultTaxRate) / 100))
        : prev.allInclusiveRate,
    }));
  };

  const handleAllInclusiveChange = (rawDigits: string) => {
    onUpdateHall((prev) => {
      if (!rawDigits) {
        return {
          ...prev,
          allInclusiveRate: undefined,
          quotedBaseRate: 0,
          discountPercent: prev.publishedRate > 0 ? 100 : 0,
        };
      }
      const incVal = Math.max(0, parseInt(rawDigits, 10) || 0);
      const { baseRate } = calculateFromInclusiveRate(incVal, prev.taxRatePercent || defaultTaxRate);
      return {
        ...prev,
        allInclusiveRate: incVal,
        quotedBaseRate: baseRate,
        discountPercent: calculateConcessionPercent(prev.publishedRate, baseRate),
      };
    });
  };

  const handleToggleAllInclusive = (checked: boolean) => {
    onUpdateHall((prev) => {
      const nextInc =
        checked && prev.quotedBaseRate > 0
          ? Math.round(prev.quotedBaseRate * (1 + (prev.taxRatePercent || defaultTaxRate) / 100))
          : undefined;
      return {
        ...prev,
        isAllInclusiveRate: checked,
        allInclusiveRate: checked ? nextInc : undefined,
      };
    });
  };

  // ─── Per-Hall Meal Session Handlers ─────────────────────────────────────────

  const handleAddMealSession = () => {
    if (isLocked) return;
    const tpl = activeMealSessionTemplates[0];
    const newId = `ms-${hall.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const loadedMenu = tpl?.defaultPresetId
      ? loadMasterMenuPreset(tpl.defaultPresetId, activeMenuPackages) || cloneBanquetMenuSpec()
      : cloneBanquetMenuSpec();
    const published = tpl?.defaultRatePerPlate ?? 350;
    const existingCount = (hall.additionalSessions || []).length;
    const nextSession: AdditionalMealSession = {
      id: newId,
      templateId: tpl?.id,
      sessionName: tpl?.name || `Meal Session #${existingCount + 2}`,
      eventDate: hall.eventDate || todayStr,
      startTime: tpl?.defaultStartTime || '10:30',
      endTime: tpl?.defaultEndTime || '11:30',
      hallId: hall.hallId,
      hallName: hall.hallName,
      paxCount: hall.gPax > 0 ? hall.gPax : 50,
      menuCategory: tpl?.defaultMenuCategory || 'Veg',
      billingMode: tpl?.defaultBillingMode || 'Per Plate',
      publishedRate: published,
      discountPercent: 0,
      negotiatedRate: published,
      taxRatePercent: tpl?.defaultTaxRatePercent ?? hall.taxRatePercent,
      menuSpec: loadedMenu,
      serviceNotes: tpl?.description || '',
    };
    onUpdateHall((prev) => ({
      ...prev,
      additionalSessions: [...(prev.additionalSessions || []), nextSession],
    }));
    setExpandedExtraSessionIds((prev) => ({ ...prev, [newId]: true }));
  };

  const handleUpdateMealSession = (
    sessionId: string,
    updater: (s: AdditionalMealSession) => AdditionalMealSession
  ) => {
    onUpdateHall((prev) => ({
      ...prev,
      additionalSessions: (prev.additionalSessions || []).map((s) =>
        s.id === sessionId ? updater(s) : s
      ),
    }));
  };

  const handleRemoveMealSession = (sessionId: string) => {
    onUpdateHall((prev) => ({
      ...prev,
      additionalSessions: (prev.additionalSessions || []).filter((s) => s.id !== sessionId),
    }));
  };

  const handleApplyMealTemplate = (sessionId: string, templateId: string) => {
    const tpl = activeMealSessionTemplates.find((t) => t.id === templateId);
    if (!tpl) {
      handleUpdateMealSession(sessionId, (s) => ({ ...s, templateId: undefined }));
      return;
    }
    const loadedMenu = tpl.defaultPresetId
      ? loadMasterMenuPreset(tpl.defaultPresetId, activeMenuPackages) || cloneBanquetMenuSpec()
      : cloneBanquetMenuSpec();
    handleUpdateMealSession(sessionId, (s) => {
      const nextPub = tpl.defaultRatePerPlate;
      const nextNet = calculateNegotiatedRateFromConcession(nextPub, s.discountPercent || 0);
      return {
        ...s,
        templateId: tpl.id,
        sessionName: tpl.name,
        startTime: tpl.defaultStartTime,
        endTime: tpl.defaultEndTime,
        menuCategory: tpl.defaultMenuCategory,
        billingMode: tpl.defaultBillingMode,
        publishedRate: nextPub,
        negotiatedRate: nextNet,
        taxRatePercent: tpl.defaultTaxRatePercent,
        menuSpec: loadedMenu,
        serviceNotes: tpl.description || s.serviceNotes,
      };
    });
  };

  // ─── Per-Hall Auxiliary Space Handlers ──────────────────────────────────────

  const handleAddAuxiliarySpace = () => {
    if (isLocked) return;
    const chosen = allVenues.find((v) => v.id === auxHallId);
    const isComp = auxChargeMode === 'Complimentary';
    const rateNum = isComp ? 0 : Number(auxRateStr) || 0;
    if (!chosen || (!isComp && rateNum <= 0)) return;
    const nextAux: SecondaryHallBooking = {
      id: `aux-${hall.id}-${Date.now()}`,
      hallId: chosen.id,
      hallName: chosen.name,
      eventDate: hall.eventDate,
      purpose: auxPurpose,
      timingType: 'preset',
      session: hall.session,
      billingType: 'Hall Rent Only',
      rate: rateNum,
      taxRatePercent: hall.taxRatePercent,
    };
    onUpdateHall((prev) => ({
      ...prev,
      secondaryHalls: [...(prev.secondaryHalls || []), nextAux],
    }));
    setAuxHallId('');
    const defPurp = activeSecondaryPurposeOptions[0];
    setAuxPurpose(defPurp?.label || 'Bridal Suite / Green Room');
    setAuxChargeMode(defPurp?.defaultChargeBasis || 'Hall Rent Only');
    setAuxRateStr('');
  };

  const handleRemoveAuxiliarySpace = (idxToRemove: number) => {
    onUpdateHall((prev) => ({
      ...prev,
      secondaryHalls: (prev.secondaryHalls || []).filter((_, idx) => idx !== idxToRemove),
    }));
  };

  // ─── Per-Hall Inclusions & AV Equipment Handlers ────────────────────────────

  const hallInclusions = hall.inclusions || [];
  const hallDetailedInclusions = hall.detailedInclusions || [];

  const handleToggleInclusion = (inc: InclusionMaster) => {
    if (isLocked) return;
    onUpdateHall((prev) => {
      const prevNames = prev.inclusions || [];
      const prevDetails = prev.detailedInclusions || [];
      if (prevNames.includes(inc.name)) {
        const nextDetails = prevDetails.filter((d) => d.name !== inc.name);
        return {
          ...prev,
          inclusions: prevNames.filter((n) => n !== inc.name),
          detailedInclusions: nextDetails,
          totalFocSavings: nextDetails
            .filter((d) => d.isFOC && d.standardRate > 0)
            .reduce((s, d) => s + d.standardRate, 0),
        };
      }
      const isComp = inc.pricingType === 'Complimentary';
      const defaultRate = inc.defaultRate || 0;
      const newItem: EnquiryInclusionItem = {
        id: inc.id || inc.name,
        name: inc.name,
        standardRate: defaultRate,
        isFOC: isComp,
        pricingType: isComp ? 'Complimentary' : 'Chargeable',
        quantity: 1,
        discountPercent: 0,
        discountAmount: 0,
        netAmount: isComp ? 0 : defaultRate,
        taxRatePercent: inc.taxRatePercent,
        sacCode: inc.sacCode,
        allowDiscount: inc.allowDiscount,
        maxDiscountPercent: inc.maxDiscountPercent,
      };
      const nextDetails = [...prevDetails, newItem];
      return {
        ...prev,
        inclusions: [...prevNames, inc.name],
        detailedInclusions: nextDetails,
        totalFocSavings: nextDetails
          .filter((d) => d.isFOC && d.standardRate > 0)
          .reduce((s, d) => s + d.standardRate, 0),
      };
    });
  };

  const handleToggleInclusionFoc = (inc: InclusionMaster) => {
    if (isLocked) return;
    onUpdateHall((prev) => {
      const prevDetails = prev.detailedInclusions || [];
      const exists = prevDetails.find((d) => d.name === inc.name);
      const nextDetails = exists
        ? prevDetails.map((d) => {
            if (d.name !== inc.name) return d;
            const nextFoc = !d.isFOC;
            const resolvedRate = d.standardRate > 0 ? d.standardRate : inc.defaultRate || 0;
            return {
              ...d,
              standardRate: resolvedRate,
              isFOC: nextFoc,
              pricingType: (nextFoc ? 'Complimentary' : 'Chargeable') as 'Complimentary' | 'Chargeable',
              discountPercent: nextFoc ? 0 : d.discountPercent || 0,
              discountAmount: nextFoc ? 0 : d.discountAmount || 0,
              netAmount: nextFoc ? 0 : resolvedRate,
            };
          })
        : [
            ...prevDetails,
            {
              id: inc.id || inc.name,
              name: inc.name,
              standardRate: inc.defaultRate || 0,
              isFOC: false,
              pricingType: 'Chargeable' as const,
              quantity: 1,
              discountPercent: 0,
              discountAmount: 0,
              netAmount: inc.defaultRate || 0,
              taxRatePercent: inc.taxRatePercent,
              sacCode: inc.sacCode,
              allowDiscount: inc.allowDiscount,
              maxDiscountPercent: inc.maxDiscountPercent,
            },
          ];
      return {
        ...prev,
        detailedInclusions: nextDetails,
        totalFocSavings: nextDetails
          .filter((d) => d.isFOC && d.standardRate > 0)
          .reduce((s, d) => s + d.standardRate, 0),
      };
    });
  };

  const handleUpdateInclusionField = (
    inc: InclusionMaster,
    patch: Partial<EnquiryInclusionItem> & { discountMode?: 'percent' | 'amount' }
  ) => {
    if (isLocked) return;
    const { discountMode, ...cleanPatch } = patch;
    onUpdateHall((prev) => {
      const nextDetails = (prev.detailedInclusions || []).map((item) => {
        if (item.name !== inc.name) return item;
        const merged: EnquiryInclusionItem = { ...item, ...cleanPatch };
        const rate = Math.max(0, Number(merged.standardRate) || 0);
        const qty = Math.max(1, Math.round(Number(merged.quantity ?? 1) || 1));
        const gross = Math.round(rate * qty);
        const allowDisc =
          merged.allowDiscount !== undefined
            ? merged.allowDiscount
            : inc.allowDiscount !== undefined
            ? inc.allowDiscount
            : true;
        const maxPct =
          merged.maxDiscountPercent !== undefined
            ? Math.max(0, Math.min(100, Number(merged.maxDiscountPercent)))
            : inc.maxDiscountPercent !== undefined
            ? Math.max(0, Math.min(100, Number(inc.maxDiscountPercent)))
            : 100;

        let pct = 0;
        let discAmt = 0;
        if (!merged.isFOC && allowDisc && maxPct > 0 && gross > 0) {
          if (discountMode === 'amount') {
            const maxDiscAmt = Math.round(gross * (maxPct / 100));
            discAmt = Math.max(0, Math.min(maxDiscAmt, Math.round(Number(merged.discountAmount) || 0)));
            pct = Number(((discAmt / gross) * 100).toFixed(2));
          } else {
            pct = Math.max(0, Math.min(maxPct, Number(merged.discountPercent) || 0));
            discAmt = Math.min(gross, Math.round(gross * (pct / 100)));
          }
        }

        return {
          ...merged,
          standardRate: rate,
          quantity: qty,
          allowDiscount: allowDisc,
          maxDiscountPercent: maxPct,
          discountPercent: pct,
          discountAmount: discAmt,
          netAmount: merged.isFOC ? 0 : Math.max(0, gross - discAmt),
        };
      });
      return {
        ...prev,
        detailedInclusions: nextDetails,
      };
    });
  };

  // Derived counts & metadata
  const primaryMenuSpec: BanquetMenuSpecification = hall.banquetMenuSpec || { categories: [] };
  const primaryDishStats = countBanquetMenuDishes(primaryMenuSpec);
  const extraSessions = hall.additionalSessions || [];
  const extraDishesTotal = extraSessions.reduce(
    (sum, s) => sum + countBanquetMenuDishes(s.menuSpec).totalDishes,
    0
  );
  const totalSessionCount = (isHallRental ? 0 : 1) + extraSessions.length;
  const totalDishesCount = (isHallRental ? 0 : primaryDishStats.totalDishes) + extraDishesTotal;
  const auxSpaces = hall.secondaryHalls || [];
  const siblingHalls = allHalls.filter((h) => h.id !== hall.id);
  const isCustomSession = !activeSessionSlots.includes(hall.session);
  const hasAnyConflict = hallConflicts.length > 0 || intraConflictMessages.length > 0;

  return (
    <article
      data-testid={`stacked-hall-card-${hallIndex}`}
      className={`rounded-xl border transition-colors bg-white ${
        hasAnyConflict
          ? 'border-rose-300'
          : isExpanded
          ? 'border-slate-300 shadow-xs'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* ─── Collapsible Hall Card Header ─────────────────────────────────────── */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/75 rounded-t-xl">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-left cursor-pointer group"
          aria-expanded={isExpanded}
        >
          <span className="text-[11px] font-mono font-bold text-teal-800 uppercase tracking-wide shrink-0">
            Hall #{hallIndex + 1}
          </span>
          <span className="text-sm font-bold text-slate-900 truncate group-hover:text-teal-800 transition-colors">
            {hall.hallName || 'Select Hall'}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
            {hall.eventDate ? formatDisplayDate(hall.eventDate) : 'Date TBD'} · {hall.session}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
            {hall.gPax || 0} Pax
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
              isHallRental
                ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                : 'bg-teal-50 text-teal-800 border border-teal-200/80'
            }`}
          >
            {isHallRental ? 'Hall Rental' : 'F&B Fullstack'}
          </span>
          {hasAnyConflict && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Conflict</span>
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {/* Right-Aligned Pre-Tax Subtotal */}
          <div className="text-right pr-1">
            <div
              className="text-sm font-mono tabular-nums font-extrabold text-slate-900 leading-tight"
              data-testid={`hall-card-subtotal-${hallIndex}`}
            >
              {formatINR(ledger.preTaxSubtotal)}
            </div>
            <div className="text-[10px] text-slate-500 font-medium leading-tight">
              Pre-Tax · {hall.taxRatePercent}% GST
            </div>
          </div>

          {/* Quick Header Action: Copy Pricing & Tariff */}
          {!isLocked && (
            <div className="relative" ref={copyMenuRef}>
              <button
                type="button"
                data-testid={`copy-pricing-header-btn-${hallIndex}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (siblingHalls.length === 0) {
                    onCopyPricingToNewHall(hall);
                  } else {
                    setCopyMenuOpen((prev) => !prev);
                  }
                }}
                title="Copy only Billing Type, Menu Category, GST %, Published Tariff & Concession % — keeps menus, sessions, breakout rooms & AV blank/independent"
                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3 h-3 text-slate-500" />
                <span>Copy Pricing &amp; Tariff</span>
              </button>

              {copyMenuOpen && siblingHalls.length > 0 && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30 text-xs">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Selective Copy (Pricing &amp; Tariff Only)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCopyMenuOpen(false);
                      onCopyPricingToNewHall(hall);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-teal-50 text-teal-900 font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>Add New Hall with This Pricing</span>
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[10px] font-semibold text-slate-400">
                    Or apply pricing onto existing hall:
                  </div>
                  {siblingHalls.map((target) => {
                    const targetIdx = allHalls.findIndex((h) => h.id === target.id);
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => {
                          setCopyMenuOpen(false);
                          onApplyPricingToExistingHall(hall, target.id);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium">
                          Hall #{targetIdx + 1}: {target.hallName}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">Apply</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Remove Hall Button (Hall #2+ only) */}
          {!isPrimaryHall && !isLocked && onRemoveHall && (
            <button
              type="button"
              data-testid={`remove-hall-btn-${hallIndex}`}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveHall();
              }}
              aria-label={`Remove Hall #${hallIndex + 1} (${hall.hallName})`}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Expand / Collapse Chevron */}
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? `Collapse ${hall.hallName}` : `Expand ${hall.hallName}`}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* ─── Expanded Hall Body (Hairline-Separated Sections, Zero Nested Box Clutter) ── */}
      {isExpanded && (
        <div className="divide-y divide-slate-200/80 border-t border-slate-200/80">
          {/* Inline Conflict Strip */}
          {hasAnyConflict && (
            <div className="px-4 py-2.5 bg-rose-50/90 text-xs text-rose-800 space-y-1">
              {hallConflicts.map((c) => (
                <div key={c.id} className="flex items-start gap-2 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{c.message}</span>
                </div>
              ))}
              {intraConflictMessages.map((msg, i) => (
                <div key={i} className="flex items-start gap-2 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          {/* ── Band 1: Venue Schedule & Compact Tariff Bar ───────────────────── */}
          <div className="p-4 space-y-3">
            {/* Compact Venue, Date, Timing, Seating & Pax Row */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Banquet Hall {isPrimaryHall ? '(Synced with Tab 1)' : '*'}
                </label>
                <select
                  aria-label={`Hall ${hallIndex + 1} Venue`}
                  value={hall.hallId}
                  disabled={isLocked}
                  onChange={(e) => handleVenueChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 cursor-pointer"
                >
                  {activeVenues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (MG {v.defaultMg})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Event Date
                </label>
                <input
                  type="date"
                  aria-label={`Hall ${hallIndex + 1} Date`}
                  value={hall.eventDate}
                  disabled={isLocked}
                  onChange={(e) =>
                    onUpdateHall((prev) => ({
                      ...prev,
                      eventDate: e.target.value,
                    }))
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
                />
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Timing Slot
                </label>
                <select
                  aria-label={`Hall ${hallIndex + 1} Timing`}
                  value={isCustomSession ? hall.session : hall.session}
                  disabled={isLocked}
                  onChange={(e) => handleSessionSelectChange(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 cursor-pointer"
                >
                  {isCustomSession && <option value={hall.session}>{hall.session}</option>}
                  {activeSessionSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                  <option value="__OPEN_CHOICE__">Custom Time...</option>
                </select>
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Seating Style
                </label>
                <select
                  aria-label={`Hall ${hallIndex + 1} Seating`}
                  value={hall.seatingArrangement}
                  disabled={isLocked}
                  onChange={(e) =>
                    onUpdateHall((prev) => ({
                      ...prev,
                      seatingArrangement: e.target.value as SeatingArrangement,
                    }))
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 cursor-pointer"
                >
                  {activeSeatingStyles.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Guaranteed Pax
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    MG {layoutMG}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label={`Hall ${hallIndex + 1} Guaranteed Pax`}
                  value={paxDraft}
                  disabled={isLocked}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '');
                    setPaxDraft(digits);
                    const parsed = parseInt(digits, 10);
                    onUpdateHall((prev) => ({
                      ...prev,
                      gPax: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
                    }));
                  }}
                  placeholder={String(layoutMG)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-bold text-slate-900 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 text-right"
                />
              </div>
            </div>

            {/* Commercial Controls Row: Billing Type, Menu Category, GST % & Tax-Inclusive Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1">
              <div className={isHallRental ? 'sm:col-span-5' : 'sm:col-span-3'}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Rate Billing Type *
                </label>
                <select
                  aria-label={`Hall ${hallIndex + 1} Rate Billing Type`}
                  value={normalizeRateBillingType(hall.rateBillingType)}
                  disabled={isLocked}
                  onChange={(e) => handleBillingTypeChange(e.target.value as RateBillingType)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 cursor-pointer"
                >
                  {CANONICAL_RATE_BILLING_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
              </div>

              {!isHallRental && (
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Menu Category *
                  </label>
                  <select
                    aria-label={`Hall ${hallIndex + 1} Menu Category`}
                    value={hall.menu}
                    disabled={isLocked}
                    onChange={(e) => handleMenuCategoryChange(e.target.value as MenuCategory)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 cursor-pointer"
                  >
                    {fnbMenuCategoryOptions.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={isHallRental ? 'sm:col-span-7' : 'sm:col-span-6'}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Applicable GST % ({minTaxRate}–{maxTaxRate}%) *
                  </label>
                  {!isHallRental && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(hall.isAllInclusiveRate)}
                        disabled={isLocked}
                        onChange={(e) => handleToggleAllInclusive(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-teal-600 border-slate-300 focus:ring-teal-500 cursor-pointer"
                      />
                      <span>Tax-Inclusive Rate</span>
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={minTaxRate}
                    max={maxTaxRate}
                    step="0.1"
                    aria-label={`Hall ${hallIndex + 1} GST Percent`}
                    value={hall.taxRatePercent}
                    disabled={isLocked}
                    onChange={(e) => handleGstChange(parseFloat(e.target.value) || defaultTaxRate)}
                    className="w-20 shrink-0 px-2 py-1.5 bg-white border border-slate-200 rounded-lg font-mono tabular-nums font-bold text-xs text-slate-800 focus:outline-none focus:border-teal-600 text-right disabled:bg-slate-100"
                  />
                  <div className="flex items-center gap-1 flex-wrap">
                    {[5, 12, 18, 23.9].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        disabled={isLocked}
                        onClick={() => handleGstChange(rate)}
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-mono tabular-nums font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          hall.taxRatePercent === rate
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {rate}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Single-Bar Tariff & Concession Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-3 py-2.5 rounded-lg bg-slate-50/90 border border-slate-200/80">
              {/* 1. Published Tariff */}
              <div className="flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">
                    {isHallRental ? 'Published Hall Tariff' : 'Published Tariff (/ Plate)'}
                  </span>
                  <span className="text-[10px] text-slate-400">Master</span>
                </div>
                <div className="mt-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono tabular-nums font-bold text-sm text-slate-900">
                  {formatINR(hall.publishedRate)}
                </div>
              </div>

              {/* 2. Concession % */}
              <div className="flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-teal-800">
                    Concession (%)
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-teal-700 font-medium">
                    -{formatINR(ledger.discountAmount)}
                  </span>
                </div>
                <div className="relative mt-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    aria-label={`Hall ${hallIndex + 1} Concession Percent`}
                    value={hall.discountPercent}
                    disabled={isLocked}
                    onChange={(e) => handleConcessionChange(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 pr-7 py-1.5 bg-white border border-teal-300/90 rounded-lg font-mono tabular-nums font-bold text-sm text-teal-950 focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
                    placeholder="0"
                  />
                  <span className="absolute right-2.5 top-2 text-xs font-bold text-teal-700">%</span>
                </div>
              </div>

              {/* 3. Negotiated Net Rate / Tax-Inclusive Net Tariff */}
              <div className="flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-amber-900">
                    {isHallRental
                      ? 'Negotiated Hall Tariff *'
                      : hall.isAllInclusiveRate
                      ? 'Tax-Inclusive Rate (/ Plate) *'
                      : 'Negotiated Net Rate (/ Plate) *'}
                  </label>
                  <span className="text-[10px] font-mono tabular-nums text-amber-800 font-semibold whitespace-nowrap">
                    {isHallRental
                      ? formatINR(ledger.baseSubtotal)
                      : hall.isAllInclusiveRate
                      ? `Base ${formatINR(ledger.baseRateNumeric)}`
                      : `${hall.gPax || 0} × ${formatINR(ledger.baseRateNumeric)} = ${formatINR(ledger.baseSubtotal)}`}
                  </span>
                </div>
                {!isHallRental && hall.isAllInclusiveRate ? (
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Hall ${hallIndex + 1} Tax-Inclusive Net Tariff`}
                    value={
                      hall.allInclusiveRate === undefined
                        ? ''
                        : formatINR(Number(hall.allInclusiveRate) || 0)
                    }
                    disabled={isLocked}
                    onChange={(e) => handleAllInclusiveChange(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="₹4,130"
                    className="mt-1 w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-mono tabular-nums font-bold text-sm text-amber-950 focus:outline-none focus:border-amber-600 disabled:bg-slate-100"
                  />
                ) : (
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Hall ${hallIndex + 1} Negotiated Net Rate`}
                    value={hall.quotedBaseRate > 0 ? formatINR(hall.quotedBaseRate) : ''}
                    disabled={isLocked}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '');
                      handleNegotiatedRateChange(digits ? parseInt(digits, 10) : 0);
                    }}
                    placeholder={isHallRental ? '₹75,000' : '₹3,150'}
                    className="mt-1 w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-mono tabular-nums font-bold text-sm text-amber-950 focus:outline-none focus:border-amber-600 disabled:bg-slate-100"
                  />
                )}
              </div>
            </div>
          </div>

          {/* ── Band 2: Meal Sessions & Menu Courses (Scoped to This Hall) ────── */}
          <div className="bg-white">
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
              <div className="flex items-center gap-2 text-xs min-w-0 flex-wrap">
                <UtensilsCrossed className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span className="font-bold text-slate-900">Meal Sessions &amp; Menu</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-600 font-medium">
                  {totalSessionCount} {totalSessionCount === 1 ? 'Session' : 'Sessions'}
                </span>
                {totalDishesCount > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-teal-800 font-semibold">
                      {totalDishesCount} {totalDishesCount === 1 ? 'Dish' : 'Dishes'}
                    </span>
                  </>
                )}
                {ledger.additionalSessionsSubtotal > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-900 font-bold">
                      +{formatINR(ledger.additionalSessionsSubtotal)} Extra Sessions
                    </span>
                  </>
                )}
              </div>

              {!isLocked && (
                <button
                  type="button"
                  data-testid={`add-meal-session-btn-${hallIndex}`}
                  onClick={handleAddMealSession}
                  className="px-2.5 py-1 bg-white hover:bg-teal-50 border border-slate-300 hover:border-teal-300 text-slate-800 hover:text-teal-900 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Meal Session</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {/* Primary Hall Menu Session */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsPrimaryMenuOpen((prev) => !prev)}
                  className="w-full px-4 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs min-w-0 flex-wrap">
                    <span className="font-mono tabular-nums font-bold text-teal-800">
                      Main Session
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800 truncate">
                      {eventTypeLabel || 'Primary Event'}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {hall.session}
                    </span>
                    {!isHallRental && primaryDishStats.totalDishes > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {primaryDishStats.totalDishes}{' '}
                          {primaryDishStats.totalDishes === 1 ? 'Dish' : 'Dishes'}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isHallRental && (
                      <span className="font-mono tabular-nums text-xs font-bold text-slate-800">
                        {formatINR(ledger.baseSubtotal)}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        isPrimaryMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {isPrimaryMenuOpen && (
                  <div className="px-4 pb-3.5">
                    {isHallRental ? (
                      <p className="pt-2.5 border-t border-slate-100 text-xs text-slate-500">
                        Configured as <strong>Hall Rental</strong> — click{' '}
                        <strong>+ Add Meal Session</strong> above if you want to attach optional Hi-Tea, Lunch, or Dinner catering for this hall.
                      </p>
                    ) : (
                      <BanquetMenuBuilder
                        value={primaryMenuSpec}
                        onChange={(nextSpec) =>
                          onUpdateHall((prev) => ({ ...prev, banquetMenuSpec: nextSpec }))
                        }
                        unitPackages={activeMenuPackages}
                        isReadOnly={isLocked}
                        isPublishedLocked={isPublishedMenuHardLocked}
                        canAdminOverride={canAdminOverrideMenu}
                        adminOverrideActive={adminOverrideUnlocked}
                        onToggleAdminOverride={onToggleAdminOverrideMenu}
                        embedded={true}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Extra Meal Sessions for This Hall */}
              {extraSessions.map((ms, sIdx) => {
                const resolved = ledger.resolvedAdditionalSessions.find((r) => r.id === ms.id);
                const dishStats = countBanquetMenuDishes(ms.menuSpec);
                const isSessOpen = Boolean(expandedExtraSessionIds[ms.id]);
                const isSessMenuOpen = Boolean(expandedExtraSessionMenuIds[ms.id]);

                return (
                  <div key={ms.id} className="bg-white">
                    <div className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/70 transition">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedExtraSessionIds((prev) => ({
                            ...prev,
                            [ms.id]: !prev[ms.id],
                          }))
                        }
                        className="flex-1 min-w-0 flex items-center gap-2 text-xs text-left flex-wrap cursor-pointer"
                      >
                        <span className="font-mono tabular-nums font-bold text-slate-600">
                          Session #{sIdx + 2}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-bold text-slate-900 truncate">{ms.sessionName}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {ms.eventDate || hall.eventDate} · {ms.startTime}–{ms.endTime}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {ms.billingMode === 'Flat' ? 'Flat Package' : `${ms.paxCount} Pax`}
                        </span>
                        {dishStats.totalDishes > 0 && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-teal-800 font-semibold">
                              {dishStats.totalDishes} {dishStats.totalDishes === 1 ? 'Dish' : 'Dishes'}
                            </span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums text-xs font-bold text-slate-900">
                          {formatINR(resolved?.netSubtotal ?? 0)}
                        </span>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMealSession(ms.id)}
                            aria-label={`Remove ${ms.sessionName}`}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedExtraSessionIds((prev) => ({
                              ...prev,
                              [ms.id]: !prev[ms.id],
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              isSessOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {isSessOpen && (
                      <div className="px-4 pb-3.5 pt-2 bg-slate-50/40 space-y-2.5 border-t border-slate-100">
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                          <div className="col-span-2">
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Template / Session Name
                            </label>
                            <div className="flex gap-1.5">
                              {activeMealSessionTemplates.length > 0 && (
                                <select
                                  value={ms.templateId || ''}
                                  disabled={isLocked}
                                  onChange={(e) => handleApplyMealTemplate(ms.id, e.target.value)}
                                  className="w-28 shrink-0 px-1.5 py-1 bg-white border border-slate-200 rounded-md text-[11px] font-semibold text-slate-700 cursor-pointer"
                                >
                                  <option value="">Custom</option>
                                  {activeMealSessionTemplates.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="text"
                                value={ms.sessionName}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    sessionName: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-0 px-2 py-1 bg-white border border-slate-200 rounded-md text-xs font-semibold text-slate-800"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Date
                            </label>
                            <input
                              type="date"
                              value={ms.eventDate}
                              disabled={isLocked}
                              onChange={(e) =>
                                handleUpdateMealSession(ms.id, (s) => ({
                                  ...s,
                                  eventDate: e.target.value,
                                }))
                              }
                              className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded-md font-mono text-[11px]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Start – End
                            </label>
                            <div className="flex items-center gap-1">
                              <input
                                type="time"
                                value={ms.startTime}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    startTime: e.target.value,
                                  }))
                                }
                                className="w-full px-1 py-1 bg-white border border-slate-200 rounded-md font-mono text-[11px]"
                              />
                              <input
                                type="time"
                                value={ms.endTime}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    endTime: e.target.value,
                                  }))
                                }
                                className="w-full px-1 py-1 bg-white border border-slate-200 rounded-md font-mono text-[11px]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Billing &amp; Pax
                            </label>
                            <div className="flex gap-1">
                              <select
                                value={ms.billingMode}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    billingMode: e.target.value as 'Per Plate' | 'Flat',
                                  }))
                                }
                                className="w-20 px-1 py-1 bg-white border border-slate-200 rounded-md text-[11px] font-semibold"
                              >
                                <option value="Per Plate">/Plate</option>
                                <option value="Flat">Flat</option>
                              </select>
                              <input
                                type="number"
                                min={0}
                                value={ms.paxCount}
                                disabled={isLocked || ms.billingMode === 'Flat'}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    paxCount: Math.max(0, parseInt(e.target.value, 10) || 0),
                                  }))
                                }
                                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-[11px] text-right disabled:bg-slate-100"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Net Rate (₹) / GST %
                            </label>
                            <div className="flex gap-1">
                              <input
                                type="number"
                                min={0}
                                value={ms.negotiatedRate}
                                disabled={isLocked}
                                onChange={(e) => {
                                  const nextNet = Math.max(0, parseInt(e.target.value, 10) || 0);
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    negotiatedRate: nextNet,
                                    discountPercent: calculateConcessionPercent(
                                      s.publishedRate || nextNet,
                                      nextNet
                                    ),
                                  }));
                                }}
                                className="w-full px-1.5 py-1 bg-white border border-amber-300 rounded-md font-mono tabular-nums font-bold text-[11px] text-right"
                              />
                              <input
                                type="number"
                                min={0}
                                max={30}
                                step="0.1"
                                value={ms.taxRatePercent}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleUpdateMealSession(ms.id, (s) => ({
                                    ...s,
                                    taxRatePercent: Math.max(0, parseFloat(e.target.value) || 0),
                                  }))
                                }
                                className="w-14 shrink-0 px-1 py-1 bg-white border border-slate-200 rounded-md font-mono tabular-nums text-[11px] text-right"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedExtraSessionMenuIds((prev) => ({
                                ...prev,
                                [ms.id]: !prev[ms.id],
                              }))
                            }
                            className="text-[11px] font-semibold text-teal-800 hover:text-teal-950 flex items-center gap-1 cursor-pointer"
                          >
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isSessMenuOpen ? 'rotate-180' : ''
                              }`}
                            />
                            <span>
                              {isSessMenuOpen ? 'Hide Session Menu' : 'Configure Session Menu'}
                              {dishStats.totalDishes > 0 ? ` (${dishStats.totalDishes} Dishes)` : ''}
                            </span>
                          </button>
                          <span className="text-[11px] font-mono tabular-nums text-slate-600">
                            Subtotal: <strong>{formatINR(resolved?.netSubtotal ?? 0)}</strong> · GST:{' '}
                            <strong>{formatINR(resolved?.taxAmount ?? 0)}</strong>
                          </span>
                        </div>

                        {isSessMenuOpen && (
                          <BanquetMenuBuilder
                            value={ms.menuSpec || { categories: [] }}
                            onChange={(nextSpec) =>
                              handleUpdateMealSession(ms.id, (s) => ({ ...s, menuSpec: nextSpec }))
                            }
                            unitPackages={activeMenuPackages}
                            isReadOnly={isLocked}
                            isPublishedLocked={isPublishedMenuHardLocked}
                            canAdminOverride={canAdminOverrideMenu}
                            adminOverrideActive={adminOverrideUnlocked}
                            onToggleAdminOverride={onToggleAdminOverrideMenu}
                            embedded={true}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Band 3: Auxiliary / Breakout Rooms Drawer (Scoped to This Hall) ─ */}
          <div className="bg-white">
            <button
              type="button"
              onClick={() => setShowAuxDrawer((prev) => !prev)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50/80 transition cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <Layers className="w-3.5 h-3.5 text-teal-700" />
                <span className="font-bold text-slate-800">Auxiliary / Breakout Rooms</span>
                {auxSpaces.length > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-teal-800 font-semibold">
                      {auxSpaces.length} {auxSpaces.length === 1 ? 'Space' : 'Spaces'}
                    </span>
                  </>
                )}
                {ledger.additionalHallsSubtotal > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-indigo-700 font-bold">
                      +{formatINR(ledger.additionalHallsSubtotal)} Pre-Tax
                    </span>
                  </>
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showAuxDrawer ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showAuxDrawer && (
              <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 space-y-2.5">
                {auxSpaces.length > 0 && (
                  <div className="space-y-1.5">
                    {auxSpaces.map((sh, aIdx) => {
                      const isLegacyPerPlate = sh.billingType === 'Per Plate';
                      const paxForAux = sh.paxCount || sh.allocatedPax || hall.gPax || 0;
                      const unitRate = Number(sh.rate) || 0;
                      const preTax = isLegacyPerPlate ? Math.round(paxForAux * unitRate) : unitRate;
                      return (
                        <div
                          key={sh.id || `${sh.hallId}-${aIdx}`}
                          className="flex items-center justify-between px-3 py-1.5 bg-slate-50 rounded-lg border border-slate-200/80 text-xs"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <strong className="text-slate-900">{sh.hallName}</strong>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-slate-600">{sh.purpose}</span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {sh.timingType === 'custom' ? sh.customTiming : sh.session || hall.session}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-bold text-slate-900">
                              {preTax === 0 ? '₹0 (FOC)' : `${formatINR(preTax)} pre-tax`}
                            </span>
                          </div>
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAuxiliarySpace(aIdx)}
                              aria-label={`Remove ${sh.hallName}`}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isLocked && (() => {
                  const isCompAux = auxChargeMode === 'Complimentary';
                  const auxRateNum = isCompAux ? 0 : Number(auxRateStr) || 0;
                  const canAddAux = Boolean(auxHallId) && (isCompAux || auxRateNum > 0);
                  const selectableAuxVenues = activeVenues.filter(
                    (v) =>
                      v.id !== hall.hallId &&
                      v.allowAsAuxiliary !== false &&
                      !auxSpaces.some((sh) => sh.hallId === v.id)
                  );

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          Auxiliary Space
                        </label>
                        <select
                          aria-label={`Hall ${hallIndex + 1} Auxiliary Space`}
                          value={auxHallId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setAuxHallId(nextId);
                            const matched = allVenues.find((v) => v.id === nextId);
                            if (matched && auxChargeMode === 'Hall Rent Only') {
                              const rent = matched.auxiliaryFlatRent || matched.baseRental || 0;
                              setAuxRateStr(rent > 0 ? String(rent) : '');
                            }
                          }}
                          className="w-full text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-teal-600"
                        >
                          <option value="">Select Room...</option>
                          {selectableAuxVenues.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          Purpose
                        </label>
                        <select
                          aria-label={`Hall ${hallIndex + 1} Auxiliary Purpose`}
                          value={auxPurpose}
                          onChange={(e) => {
                            const nextPurpose = e.target.value;
                            setAuxPurpose(nextPurpose);
                            const pm = activeSecondaryPurposeOptions.find((p) => p.label === nextPurpose);
                            if (pm?.defaultChargeBasis === 'Complimentary') {
                              setAuxChargeMode('Complimentary');
                              setAuxRateStr('');
                            } else if (pm?.defaultChargeBasis === 'Hall Rent Only') {
                              setAuxChargeMode('Hall Rent Only');
                              const matched = allVenues.find((v) => v.id === auxHallId);
                              const rent = matched?.auxiliaryFlatRent || matched?.baseRental || 0;
                              if (rent > 0 && !auxRateStr) setAuxRateStr(String(rent));
                            }
                          }}
                          className="w-full text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-teal-600"
                        >
                          {activeSecondaryPurposeOptions.map((p) => (
                            <option key={p.id} value={p.label}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          Charge Basis
                        </label>
                        <select
                          value={auxChargeMode}
                          onChange={(e) => {
                            const mode = e.target.value as 'Hall Rent Only' | 'Complimentary';
                            setAuxChargeMode(mode);
                            if (mode === 'Complimentary') {
                              setAuxRateStr('');
                            } else {
                              const matched = allVenues.find((v) => v.id === auxHallId);
                              const rent = matched?.auxiliaryFlatRent || matched?.baseRental || 0;
                              if (rent > 0 && !auxRateStr) setAuxRateStr(String(rent));
                            }
                          }}
                          className="w-full text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-teal-600"
                        >
                          <option value="Hall Rent Only">Flat Hall Rental (₹)</option>
                          <option value="Complimentary">Complimentary (₹0)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {isCompAux ? 'Tariff (FOC)' : 'Flat Rent (₹)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={isCompAux}
                          value={
                            isCompAux
                              ? '₹0 (FOC)'
                              : auxRateStr
                              ? formatINR(Number(auxRateStr) || 0)
                              : ''
                          }
                          onChange={(e) => setAuxRateStr(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="Enter rent"
                          className="w-full text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 font-mono tabular-nums font-semibold text-slate-800 focus:outline-none focus:border-teal-600 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!canAddAux}
                        onClick={handleAddAuxiliarySpace}
                        className="w-full py-1.5 bg-white hover:bg-teal-50 border border-slate-300 hover:border-teal-300 disabled:opacity-45 disabled:cursor-not-allowed text-slate-800 hover:text-teal-900 font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap transition-colors"
                      >
                        + Add Space
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* ── Band 4: Package Inclusions & AV Equipment Drawer (Per-Hall) ──── */}
          <div className="bg-white rounded-b-xl">
            <button
              type="button"
              onClick={() => setShowInclusionsDrawer((prev) => !prev)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50/80 transition cursor-pointer rounded-b-xl"
            >
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                <span className="font-bold text-slate-800">AV Equipment &amp; Package Inclusions</span>
                {hallInclusions.length > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-teal-800 font-semibold">
                      {hallInclusions.length} Selected
                    </span>
                  </>
                )}
                {ledger.inclusionsSubtotal > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-indigo-700 font-bold">
                      +{formatINR(ledger.inclusionsSubtotal)} Billed
                    </span>
                  </>
                )}
                {ledger.inclusionsFocSavings > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                      {formatINR(ledger.inclusionsFocSavings)} FOC
                    </span>
                  </>
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showInclusionsDrawer ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showInclusionsDrawer && (
              <div className="px-4 pb-4 pt-2.5 border-t border-slate-100 space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {availableInclusions.map((inc) => {
                    const isChecked = hallInclusions.includes(inc.name);
                    const detailedItem = hallDetailedInclusions.find((d) => d.name === inc.name);
                    const resolvedItem = ledger.resolvedInclusions.find((r) => r.name === inc.name);
                    const isFOC = detailedItem
                      ? detailedItem.isFOC
                      : inc.pricingType === 'Complimentary';
                    const rate =
                      detailedItem?.standardRate !== undefined
                        ? detailedItem.standardRate
                        : inc.defaultRate || 0;
                    const allowDisc = inc.allowDiscount !== false;
                    const maxDiscPct = inc.maxDiscountPercent ?? 100;
                    const currentDiscPct = detailedItem?.discountPercent ?? 0;

                    return (
                      <div
                        key={inc.id || inc.name}
                        className={`p-2.5 rounded-lg border space-y-2 text-xs transition-colors ${
                          isChecked
                            ? 'bg-teal-50/50 border-teal-300/80'
                            : 'bg-slate-50/50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isLocked}
                              onChange={() => handleToggleInclusion(inc)}
                              className="rounded text-teal-600 w-3.5 h-3.5 shrink-0"
                            />
                            <span className="truncate font-semibold text-slate-800">{inc.name}</span>
                          </label>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isChecked && (
                              <span className="text-[10px] font-mono tabular-nums text-slate-500">
                                {inc.pricingType === 'Chargeable' && inc.defaultRate > 0
                                  ? formatINR(inc.defaultRate)
                                  : 'FOC'}
                              </span>
                            )}
                            {isChecked && (
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() => handleToggleInclusionFoc(inc)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                  isFOC
                                    ? 'bg-emerald-600 text-white hover:bg-amber-600'
                                    : 'bg-indigo-600 text-white hover:bg-emerald-600'
                                }`}
                              >
                                {isFOC ? 'FOC (Free)' : 'Chargeable'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isChecked && !isFOC && (
                          <div className="grid grid-cols-12 gap-1.5 pt-1.5 border-t border-teal-200/60 items-end">
                            <div className="col-span-4">
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Rate (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={100}
                                disabled={isLocked}
                                value={rate}
                                onChange={(e) =>
                                  handleUpdateInclusionField(inc, {
                                    standardRate: Math.max(0, Number(e.target.value) || 0),
                                    discountMode: 'percent',
                                  })
                                }
                                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded font-mono tabular-nums font-bold text-slate-900 text-[11px]"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Disc %
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={maxDiscPct}
                                step={1}
                                disabled={isLocked || !allowDisc}
                                value={allowDisc ? currentDiscPct : 0}
                                onChange={(e) =>
                                  handleUpdateInclusionField(inc, {
                                    discountPercent: Math.max(
                                      0,
                                      Math.min(maxDiscPct, Number(e.target.value) || 0)
                                    ),
                                    discountMode: 'percent',
                                  })
                                }
                                className="w-full px-1 py-1 bg-white border border-slate-200 rounded font-mono tabular-nums font-bold text-amber-800 text-[11px] disabled:bg-slate-100"
                              />
                            </div>
                            <div className="col-span-3">
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Disc (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={100}
                                disabled={isLocked || !allowDisc}
                                value={
                                  allowDisc
                                    ? resolvedItem?.discountAmount ?? detailedItem?.discountAmount ?? 0
                                    : 0
                                }
                                onChange={(e) =>
                                  handleUpdateInclusionField(inc, {
                                    discountAmount: Math.max(0, Number(e.target.value) || 0),
                                    discountMode: 'amount',
                                  })
                                }
                                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded font-mono tabular-nums font-bold text-amber-800 text-[11px] disabled:bg-slate-100"
                              />
                            </div>
                            <div className="col-span-3 text-right">
                              <span className="block text-[10px] font-semibold text-slate-500">
                                Net
                              </span>
                              <span className="font-mono tabular-nums font-extrabold text-indigo-800 text-xs">
                                {formatINR(
                                  resolvedItem?.netAmount ??
                                    Math.max(0, rate - Math.round(rate * (currentDiscPct / 100)))
                                )}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
};
