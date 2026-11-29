// ==============================================================================
// LogiSphere AI Demo — Driver Operations Management Screen
// 100% Symmetrical with DriversView.tsx in UI, theme, modal, and data tables
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  UserPlus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  X,
  Phone,
  Mail,
  ShieldCheck,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { MOCK_DRIVERS } from '../data/drivers.mock';
import { MOCK_TRIPS } from '../data/trips.mock';
import type { Driver, Trip } from '../../../types';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { ConfirmationDialog } from '../../../components/common/ConfirmationDialog';
import { isValidPhoneNumber } from '../../../utils/validation';

interface DemoDriversScreenProps {
  onNavigate?: (route: string) => void;
}

function isLicenseExpired(expiry?: string): boolean {
  if (!expiry || typeof expiry !== 'string') return false;
  const trimmed = expiry.trim();
  if (!trimmed) return false;
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/').map(Number);
    if (parts.length < 2) return false;
    const [mm, yyyy] = parts;
    if (!mm || !yyyy || mm < 1 || mm > 12) return false;
    const endOfMonth = new Date(yyyy, mm, 0, 23, 59, 59);
    return endOfMonth < new Date();
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed) < new Date();
}

function countCompletedTripsForDriver(driver: Driver, allTrips: Trip[]): number {
  if (!driver) return 0;
  const driverID = String(driver.id || driver.driverID || driver.userID || '').toLowerCase();
  const driverEmail = String(driver.email || '').toLowerCase();
  const driverName = String(driver.name || '').toLowerCase();

  const completedCountFromStore = Array.isArray(allTrips)
    ? allTrips.filter((t) => {
        const tDriverID = String(t.driverID || '').toLowerCase();
        const tDriverName = String(t.driverName || '').toLowerCase();
        const matchesDriver =
          (driverID && tDriverID === driverID) ||
          (driverName && tDriverName === driverName) ||
          (driverEmail && tDriverID === driverEmail);

        const st = String(t.status || '').toUpperCase();
        return matchesDriver && (st === 'DELIVERED' || st === 'COMPLETED');
      }).length
    : 0;

  return Math.max(Number((driver as any)?.trips ?? 0), completedCountFromStore);
}

export const DemoDriversScreen: React.FC<DemoDriversScreenProps> = ({ onNavigate }) => {
  const [drivers, setDrivers] = useState<Driver[]>(() => [...MOCK_DRIVERS]);
  const [search, setSearch] = useState('');

  // Modal State
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [activeDriver, setActiveDriver] = useState<Driver | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [newDriverCredentials, setNewDriverCredentials] = useState<{ email: string; temporaryPassword?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Delete Confirmation State
  const [driverToDelete, setDriverToDelete] = useState<Driver | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [driverScore, setDriverScore] = useState('95');
  const [status, setStatus] = useState('AVAILABLE');

  const openCreateModal = () => {
    setActiveDriver(null);
    setName('');
    setEmail('');
    setPhoneNo('');
    setLicenseNumber('');
    setLicenseExpiry('');
    setDriverScore('95');
    setStatus('AVAILABLE');
    setFormError(null);
    setNewDriverCredentials(null);
    setCopied(false);
    setModalMode('create');
  };

  const openEditModal = (drv: Driver) => {
    setActiveDriver(drv);
    setName(drv.name || '');
    setEmail(drv.email || '');
    setPhoneNo(drv.phoneNo || '');
    setLicenseNumber(drv.licenseNumber || (drv as any).licenseNo || '');
    setLicenseExpiry(drv.licenseExpiry || (drv as any).licenseExpiryDate || '');
    setDriverScore(String(drv.driverScore ?? (drv as any).safetyScore ?? 95));
    setStatus(String(drv.status || 'AVAILABLE').toUpperCase().replace(/\s+/g, '_'));
    setFormError(null);
    setNewDriverCredentials(null);
    setModalMode('edit');
  };

  const closeModal = () => {
    setModalMode(null);
    setActiveDriver(null);
    setFormError(null);
    setNewDriverCredentials(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Driver name is required');
      return;
    }
    if (!email.trim() && modalMode === 'create') {
      setFormError('Email address is required for driver login');
      return;
    }
    if (phoneNo.trim() && !isValidPhoneNumber(phoneNo)) {
      setFormError('Please enter a valid 10-digit phone number (e.g. 9876543210 or +91 98765 43210)');
      return;
    }

    if (modalMode === 'create') {
      const tempPass = `Demo@${Math.floor(1000 + Math.random() * 9000)}`;
      const newD: Driver = {
        id: `drv-demo-${Date.now()}`,
        driverID: `drv-demo-${Date.now()}`,
        userID: `drv-demo-${Date.now()}`,
        name: name.trim(),
        email: email.trim(),
        phoneNo: phoneNo.trim() || undefined,
        licenseNumber: licenseNumber.trim() || undefined,
        licenseExpiry: licenseExpiry.trim() || undefined,
        driverScore: Number(driverScore) || 95,
        status,
        role: 'ROLE_DRIVER',
      };
      setDrivers((prev) => [newD, ...prev]);
      setNewDriverCredentials({
        email: email.trim(),
        temporaryPassword: tempPass,
      });
    } else if (modalMode === 'edit' && activeDriver) {
      setDrivers((prev) =>
        prev.map((d) =>
          d.id === activeDriver.id
            ? {
                ...d,
                name: name.trim(),
                phoneNo: phoneNo.trim() || undefined,
                licenseNumber: licenseNumber.trim() || undefined,
                licenseExpiry: licenseExpiry.trim() || undefined,
                driverScore: Number(driverScore) || 95,
                status,
              }
            : d
        )
      );
      closeModal();
    }
  };

  const confirmDelete = () => {
    if (!driverToDelete) return;
    const id = driverToDelete.driverID || driverToDelete.userID || driverToDelete.id;
    setDrivers((prev) => prev.filter((d) => (d.driverID || d.userID || d.id) !== id));
    setDriverToDelete(null);
  };

  const copyPassword = () => {
    if (newDriverCredentials?.temporaryPassword) {
      navigator.clipboard.writeText(newDriverCredentials.temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter((d) => {
      const license = d.licenseNumber || (d as any).licenseNo || '';
      return (
        (d.name || '').toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q) ||
        (d.phoneNo || '').toLowerCase().includes(q) ||
        license.toLowerCase().includes(q)
      );
    });
  }, [drivers, search]);

  return (
    <div>
      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Drivers
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Registered commercial drivers, credentials, safety scores, and duty status.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => setDrivers([...MOCK_DRIVERS])}
            className="btn-secondary"
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
          >
            <RefreshCw size={14} />
            <span>Reset Demo Data</span>
          </button>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('add-staff')}
              className="btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
            >
              <UserPlus size={16} />
              <span>Add Staff</span>
            </button>
          )}

          <button type="button" onClick={openCreateModal} className="btn-primary">
            <UserPlus size={16} />
            <span>Enroll Driver</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="app-card" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem' }}>
        <div style={{ position: 'relative', width: '100%' }}>
          <Search size={16} color="#9CA3AF" style={{ position: 'absolute', left: 12, top: 11 }} />
          <input
            type="text"
            placeholder="Search name, license or contact..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '0.5rem 0.75rem 0.5rem 2.25rem',
              borderRadius: 8,
              border: '1px solid #D1D5DB',
              fontSize: '0.875rem',
              outline: 'none',
            }}
          />
        </div>
      </div>

      {/* Drivers Table */}
      <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="data-table-container" style={{ border: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Driver Name</th>
                <th>Contact Details</th>
                <th>Commercial CDL / License</th>
                <th>Completed Trips</th>
                <th>Safety Score</th>
                <th>Duty Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDrivers.length > 0 ? (
                filteredDrivers.map((drv) => {
                  const license = drv.licenseNumber || (drv as any).licenseNo || 'CDL-PENDING';
                  const expiry = drv.licenseExpiry || (drv as any).licenseExpiryDate || '';
                  const expired = isLicenseExpired(expiry);
                  const completedTrips = countCompletedTripsForDriver(drv, MOCK_TRIPS);
                  const score = drv.driverScore ?? (drv as any).safetyScore ?? 95;

                  return (
                    <tr key={drv.id || drv.driverID || drv.email}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              background: '#FEF3C7',
                              color: '#B45309',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              flexShrink: 0,
                            }}
                          >
                            {drv.name ? drv.name.slice(0, 2).toUpperCase() : 'DR'}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: '#111827' }}>{drv.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>{drv.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '0.8rem' }}>
                          {drv.phoneNo ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#374151' }}>
                              <Phone size={12} color="#6B7280" />
                              <span>{drv.phoneNo}</span>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>No phone listed</span>
                          )}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.75rem', color: '#6B7280' }}>
                            <Mail size={11} color="#6B7280" />
                            <span>{drv.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span className="ops-mono" style={{ fontWeight: 700, color: '#1F2937' }}>
                            {license}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: expired ? '#DC2626' : '#6B7280',
                              }}
                            >
                              Exp: {expiry || 'N/A'}
                            </span>
                            {expired && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  padding: '0.12rem 0.45rem',
                                  borderRadius: 4,
                                  backgroundColor: '#FEE2E2',
                                  border: '1px solid #FECACA',
                                  color: '#991B1B',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                }}
                              >
                                <AlertTriangle size={11} />
                                Expired
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: '#111827' }}>
                        {completedTrips}
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.55rem',
                            borderRadius: 6,
                            fontSize: '0.8rem',
                            fontWeight: 800,
                            background: score >= 90 ? '#D1FAE5' : score >= 75 ? '#FEF3C7' : '#FEE2E2',
                            color: score >= 90 ? '#065F46' : score >= 75 ? '#B45309' : '#991B1B',
                          }}
                        >
                          {score}%
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={drv.status || 'AVAILABLE'} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => openEditModal(drv)}
                            className="btn-secondary"
                            style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
                            title="Edit Driver"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDriverToDelete(drv)}
                            className="btn-secondary"
                            style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', color: '#EF4444' }}
                            title="Delete Driver"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6B7280' }}>
                    No commercial drivers found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enroll / Edit Driver Modal */}
      {modalMode && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: 520 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                {modalMode === 'create' ? 'Enroll Commercial Driver' : 'Edit Driver Profile'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Generated Credentials Alert Banner */}
            {newDriverCredentials && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  padding: '1rem',
                  borderRadius: 8,
                  marginBottom: '1.25rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#065F46', fontWeight: 700, marginBottom: '0.25rem' }}>
                  <ShieldCheck size={18} />
                  <span>Driver Account Created Successfully</span>
                </div>
                <p style={{ fontSize: '0.8rem', color: '#047857', margin: '0 0 0.5rem 0' }}>
                  Provide these credentials to the driver for logging into the mobile application:
                </p>

                <div style={{ background: '#FFFFFF', padding: '0.5rem 0.75rem', borderRadius: 6, border: '1px solid #D1FAE5', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Email: <strong>{newDriverCredentials.email}</strong></div>
                    <div className="ops-mono" style={{ fontSize: '0.85rem', color: '#111827', fontWeight: 700 }}>
                      Temp Password: {newDriverCredentials.temporaryPassword}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copyPassword}
                    className="btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
                  >
                    {copied ? <Check size={13} color="#10B981" /> : <Copy size={13} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-primary"
                  style={{ width: '100%', marginTop: '0.75rem', justifyContent: 'center' }}
                >
                  Done
                </button>
              </div>
            )}

            {!newDriverCredentials && (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {formError && (
                  <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.65rem 0.85rem', borderRadius: 8, color: '#991B1B', fontSize: '0.8rem' }}>
                    {formError}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Raj Patel"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required={modalMode === 'create'}
                    disabled={modalMode === 'edit'}
                    placeholder="driver@logisphere.demo"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: modalMode === 'edit' ? '#F9FAFB' : '#FFFFFF' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 98765 00000"
                      value={phoneNo}
                      onChange={(e) => setPhoneNo(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                      Commercial License (CDL)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. GJ0120180012345"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', alignItems: 'end' }}>
                  <div style={{ minWidth: 0 }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4, whiteSpace: 'nowrap' }}>
                      License Expiry (MM/YYYY)
                    </label>
                    <input
                      type="text"
                      placeholder="12/2028"
                      value={licenseExpiry}
                      onChange={(e) => setLicenseExpiry(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                      Safety Score (0-100)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={driverScore}
                      onChange={(e) => setDriverScore(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                      Duty Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: '#FFFFFF' }}
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="ON_TRIP">On Trip</option>
                      <option value="OFF_DUTY">Off Duty</option>
                      <option value="SUSPENDED">Suspended</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', borderTop: '1px solid #F3F4F6', paddingTop: '1rem' }}>
                  <button type="button" onClick={closeModal} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    {modalMode === 'create' ? 'Enroll Driver' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={Boolean(driverToDelete)}
        onClose={() => setDriverToDelete(null)}
        onConfirm={confirmDelete}
        title="Delete Driver"
        message={`Are you sure you want to delete driver "${driverToDelete?.name || driverToDelete?.driverID || driverToDelete?.id || ''}"?`}
        confirmLabel="Delete Driver"
        tone="danger"
      />
    </div>
  );
};
