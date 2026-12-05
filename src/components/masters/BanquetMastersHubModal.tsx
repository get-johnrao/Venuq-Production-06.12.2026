import React, { useState } from 'react';
import { VenueMasterModal } from '../VenueMasterModal';
import { MenuPackageMasterModal } from './MenuPackageMasterModal';
import { MenuCoursesMasterModal } from './MenuCoursesMasterModal';
import { InclusionMasterModal } from './InclusionMasterModal';
import { EventTypeMasterModal } from './EventTypeMasterModal';
import { CorporateClientMasterModal } from './CorporateClientMasterModal';
import { LeadSourceMasterModal } from './LeadSourceMasterModal';
import { AccountHandlerMasterModal } from './AccountHandlerMasterModal';
import { SettlementModeMasterModal } from './SettlementModeMasterModal';
import { CashierInvoiceSeriesMasterModal } from './CashierInvoiceSeriesMasterModal';
import { ProformaInvoiceMasterModal } from './ProformaInvoiceMasterModal';
import { SessionSlotsMasterModal } from './SessionSlotsMasterModal';
import { DropdownClassificationsMasterModal } from './DropdownClassificationsMasterModal';
import { BillingTariffsRulesMasterModal } from './BillingTariffsRulesMasterModal';
import { BeoPresetsMasterModal } from './BeoPresetsMasterModal';
import { MuhurthamCalendarMasterModal } from './MuhurthamCalendarMasterModal';
import { ErpFoundationMasterModal } from './ErpFoundationMasterModal';
import { MealSessionTemplatesMasterModal } from './MealSessionTemplatesMasterModal';
import { VenueBrochureMasterModal } from './VenueBrochureMasterModal';

export type MasterTabType =
  | 'venues'
  | 'venueBrochure'
  | 'sessionSlots'
  | 'mealSessions'
  | 'menuPackages'
  | 'menuCourses'
  | 'inclusions'
  | 'eventTypes'
  | 'classifications'
  | 'beoPresets'
  | 'muhurthamDates'
  | 'corporateClients'
  | 'leadSources'
  | 'accountHandlers'
  | 'billingTariffs'
  | 'settlementModes'
  | 'invoiceSeries'
  | 'proformaSettings'
  | 'erpMasters';

interface BanquetMastersHubModalProps {
  initialTab?: MasterTabType;
  initialItemId?: string;
  onClose: () => void;
}

export const BanquetMastersHubModal: React.FC<BanquetMastersHubModalProps> = ({
  initialTab = 'venues',
  initialItemId,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<MasterTabType>(initialTab);
  const handleSelect = (t: string) => setActiveTab(t as MasterTabType);

  switch (activeTab) {
    case 'venues':
      return <VenueMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'venueBrochure':
      return <VenueBrochureMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'sessionSlots':
      return <SessionSlotsMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'mealSessions':
      return <MealSessionTemplatesMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'menuPackages':
      return <MenuPackageMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'menuCourses':
      return <MenuCoursesMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'inclusions':
      return <InclusionMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'eventTypes':
      return <EventTypeMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'classifications':
      return <DropdownClassificationsMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'beoPresets':
      return <BeoPresetsMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'muhurthamDates':
      return <MuhurthamCalendarMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'corporateClients':
      return (
        <CorporateClientMasterModal
          initialClientIdToEdit={initialItemId}
          onClose={onClose}
          onSelectTab={handleSelect}
        />
      );
    case 'leadSources':
      return <LeadSourceMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'accountHandlers':
      return <AccountHandlerMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'billingTariffs':
      return <BillingTariffsRulesMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'settlementModes':
      return <SettlementModeMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'invoiceSeries':
      return <CashierInvoiceSeriesMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'proformaSettings':
      return <ProformaInvoiceMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    case 'erpMasters':
      return <ErpFoundationMasterModal onClose={onClose} onSelectTab={handleSelect} />;
    default:
      return <VenueMasterModal onClose={onClose} onSelectTab={handleSelect} />;
  }
};
