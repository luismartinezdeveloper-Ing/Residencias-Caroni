import React, { useState } from 'react';
import { LeadRecord, getActiveLead } from '../services/leadService';
import { ConfidentialityContext, InvestorCredentials } from './confidentialityTypes';

export { type InvestorCredentials } from './confidentialityTypes';

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Safe fallback for restricted storage mode
  }
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Safe fallback for restricted storage mode
  }
}

export const ConfidentialityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAccredited, setIsAccredited] = useState<boolean>(() => {
    return safeGetStorage('caroni_accredited') === 'true';
  });

  const [activeLead, setActiveLead] = useState<LeadRecord | null>(() => {
    return getActiveLead();
  });

  const [credentials, setCredentials] = useState<InvestorCredentials | null>(() => {
    const saved = safeGetStorage('caroni_credentials');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    const lead = getActiveLead();
    if (lead) {
      return {
        holderName: lead.fullName,
        representativeOrg: lead.interestType === 'inversion' ? 'Inversión Patrimonial' : 'Cliente Privado',
        accessCode: 'LEAD-DESBLOQUEADO',
        isAccredited: true,
        unlockedAt: lead.timestamp,
        leadData: lead,
      };
    }
    return null;
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isAdvisorMode, setIsAdvisorMode] = useState<boolean>(() => {
    const savedMode = safeGetStorage('caroni_advisor_mode');
    if (savedMode !== null) return savedMode === 'true';
    return safeGetStorage('caroni_accredited') === 'true';
  });
  const [targetAfterAuth, setTargetAfterAuth] = useState<string | undefined>(undefined);

  const unlockWithLead = (lead: LeadRecord) => {
    const creds: InvestorCredentials = {
      holderName: lead.fullName,
      representativeOrg: lead.interestType === 'family_office' ? 'Family Office / Fondo' : lead.interestType === 'inversion' ? 'Inversión Patrimonial' : 'Residencial',
      accessCode: 'LEAD-DESBLOQUEADO',
      isAccredited: true,
      unlockedAt: lead.timestamp,
      leadData: lead,
    };
    setIsAccredited(true);
    setActiveLead(lead);
    setCredentials(creds);
    setIsAdvisorMode(true);
    safeSetStorage('caroni_accredited', 'true');
    safeSetStorage('caroni_advisor_mode', 'true');
    safeSetStorage('caroni_credentials', JSON.stringify(creds));
    setIsAuthModalOpen(false);
  };

  const applyAccreditation = (name: string, normalizedCode: string, org?: string, accessToken?: string) => {
    const creds: InvestorCredentials = {
      holderName: name.trim() || 'Comprador Acreditado',
      representativeOrg: org?.trim() || 'Fideicomiso Patrimonial Privado',
      accessCode: normalizedCode,
      isAccredited: true,
      unlockedAt: new Date().toISOString(),
    };
    setIsAccredited(true);
    setCredentials(creds);
    setIsAdvisorMode(true);
    safeSetStorage('caroni_accredited', 'true');
    safeSetStorage('caroni_advisor_mode', 'true');
    safeSetStorage('caroni_credentials', JSON.stringify(creds));
    if (accessToken) {
      safeSetStorage('caroni_access_token', accessToken);
    }
    setIsAuthModalOpen(false);
  };

  const authenticate = async (name: string, code: string, org?: string): Promise<boolean> => {
    const normalizedCode = String(code || '').trim().toUpperCase();
    if (!normalizedCode) return false;

    // El servidor es la única autoridad: los códigos válidos viven en ACCESS_CODES
    // y nunca en el bundle del cliente. Sin respuesta 2xx del servidor no hay acceso.
    try {
      const response = await fetch('/api/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), code: normalizedCode, org: org?.trim() }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          applyAccreditation(name, normalizedCode, org, data.accessToken);
          return true;
        }
      }
      return false;
    } catch {
      // Sin red no es posible verificar el código: se rechaza (falla cerrado)
      return false;
    }
  };

  const revokeAccess = () => {
    setIsAccredited(false);
    setIsAdvisorMode(false);
    setCredentials(null);
    setActiveLead(null);
    safeRemoveStorage('caroni_accredited');
    safeRemoveStorage('caroni_advisor_mode');
    safeRemoveStorage('caroni_credentials');
    safeRemoveStorage('caroni_active_lead');
    safeRemoveStorage('caroni_access_token');
  };

  const openAuthModal = (targetSection?: string) => {
    setTargetAfterAuth(targetSection);
    setIsAuthModalOpen(true);
  };

  const toggleAdvisorMode = () => {
    setIsAdvisorMode(prev => {
      const next = !prev;
      safeSetStorage('caroni_advisor_mode', String(next));
      return next;
    });
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  return (
    <ConfidentialityContext.Provider
      value={{
        isAccredited,
        credentials,
        activeLead,
        authenticate,
        unlockWithLead,
        revokeAccess,
        isAuthModalOpen,
        openAuthModal,
        isAdvisorMode,
        toggleAdvisorMode,
        closeAuthModal,
        targetAfterAuth,
      }}
    >
      {children}
    </ConfidentialityContext.Provider>
  );
};

export { useConfidentiality } from '../hooks/useConfidentiality';
