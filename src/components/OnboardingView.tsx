import { useState } from 'react';
import { AlertTriangle, Building2, Factory, Wrench } from 'lucide-react';
import type { Category } from '../types/uptime';
import { useLanguage } from '../lib/i18nContext';

interface OnboardingViewProps {
  userEmail: string;
  userDisplayName: string;
  categories: Category[];
  onSaveBuyer: (data: {
    companyName: string;
    plantLocation: string;
    city: string;
    latitude: number;
    longitude: number;
    contactPerson: string;
    hourlyDowntimeCostInr: number;
  }) => Promise<void>;
  onSaveSupplier: (data: {
    businessName: string;
    businessType: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
    generalPartsText: string;
    categoryIds: number[];
    notifyInApp: boolean;
    notifyHighUrgencyOnly: boolean;
    maxAlertRadiusKm: number;
  }) => Promise<void>;
  onSaveTechnician: (data: {
    fullName: string;
    specialty: string;
    city: string;
    phone: string;
    isAvailable: boolean;
  }) => Promise<void>;
}

const HUB_PRESETS = [
  { label: 'Pimpri-Chinchwad MIDC, Pune', city: 'Pune', lat: 18.6298, lng: 73.7997 },
  { label: 'Chakan Industrial Area, Pune', city: 'Pune', lat: 18.7606, lng: 73.8636 },
  { label: 'Peenya Industrial Area, Bengaluru', city: 'Bengaluru', lat: 13.0285, lng: 77.5197 },
  { label: 'Sriperumbudur Industrial Corridor, Chennai', city: 'Chennai', lat: 12.9675, lng: 79.9419 },
];

export function OnboardingView({
  userEmail,
  userDisplayName,
  categories,
  onSaveBuyer,
  onSaveSupplier,
  onSaveTechnician,
}: OnboardingViewProps) {
  const { t } = useLanguage();
  const [roleChoice, setRoleChoice] = useState<'buyer' | 'supplier' | 'technician'>('buyer');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Buyer form state
  const [companyName, setCompanyName] = useState('');
  const [plantLocation, setPlantLocation] = useState('');
  const [buyerCity, setBuyerCity] = useState('Pune');
  const [buyerLat, setBuyerLat] = useState('18.6298');
  const [buyerLng, setBuyerLng] = useState('73.7997');
  const [contactPerson, setContactPerson] = useState(userDisplayName || '');
  const [hourlyDowntimeCost, setHourlyDowntimeCost] = useState('25000');

  // Supplier form state
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('Distributor');
  const [address, setAddress] = useState('');
  const [supplierCity, setSupplierCity] = useState('Pune');
  const [supplierLat, setSupplierLat] = useState('18.6450');
  const [supplierLng, setSupplierLng] = useState('73.8280');
  const [selectedCatIds, setSelectedCatIds] = useState<number[]>(
    categories.length > 0 ? [categories[0].id] : [],
  );
  const [generalPartsText, setGeneralPartsText] = useState('');
  const [notifyInApp, setNotifyInApp] = useState(true);
  const [notifyHighUrgencyOnly, setNotifyHighUrgencyOnly] = useState(false);
  const [maxAlertRadiusKm, setMaxAlertRadiusKm] = useState('30');

  // Technician form state (always self-registered as unverified)
  const [techFullName, setTechFullName] = useState(userDisplayName || '');
  const [techSpecialty, setTechSpecialty] = useState('');
  const [techCity, setTechCity] = useState('Pune');
  const [techPhone, setTechPhone] = useState('');
  const [techAvailable, setTechAvailable] = useState(true);

  const toggleCategory = (id: number) => {
    setSelectedCatIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBuyerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSaveBuyer({
        companyName,
        plantLocation,
        city: buyerCity,
        latitude: Number(buyerLat),
        longitude: Number(buyerLng),
        contactPerson,
        hourlyDowntimeCostInr: Number(hourlyDowntimeCost) || 25000,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('onboard.errSaveBuyer'));
    } finally {
      setSaving(false);
    }
  };

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedCatIds.length === 0) {
      setError(t('onboard.errCategoryRequired'));
      return;
    }
    setSaving(true);
    try {
      await onSaveSupplier({
        businessName,
        businessType,
        address,
        city: supplierCity,
        latitude: Number(supplierLat),
        longitude: Number(supplierLng),
        generalPartsText,
        categoryIds: selectedCatIds,
        notifyInApp,
        notifyHighUrgencyOnly,
        maxAlertRadiusKm: Number(maxAlertRadiusKm) || 30,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('onboard.errSaveSupplier'));
    } finally {
      setSaving(false);
    }
  };

  const handleTechnicianSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSaveTechnician({
        fullName: techFullName,
        specialty: techSpecialty,
        city: techCity,
        phone: techPhone,
        isAvailable: techAvailable,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('onboard.errSaveTech'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          {t('onboard.setupKicker', { email: userEmail })}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          {t('onboard.title')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t('onboard.subtitle')}</p>

        <div className="mt-6 grid grid-cols-1 gap-2 rounded-lg bg-slate-100 p-1 sm:grid-cols-3 sm:gap-2">
          <button
            type="button"
            onClick={() => setRoleChoice('buyer')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              roleChoice === 'buyer'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Factory className="h-4 w-4 shrink-0" />
            {t('onboard.roleBuyer')}
          </button>
          <button
            type="button"
            onClick={() => setRoleChoice('supplier')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              roleChoice === 'supplier'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-4 w-4 shrink-0" />
            {t('onboard.roleSupplier')}
          </button>
          <button
            type="button"
            onClick={() => setRoleChoice('technician')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              roleChoice === 'technician'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="h-4 w-4 shrink-0" />
            {t('onboard.roleTechnician')}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {roleChoice === 'buyer' ? (
          <form onSubmit={handleBuyerSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.buyerCompany')}
                </label>
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={t('onboard.buyerCompanyPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.contactPerson')}
                </label>
                <input
                  required
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder={t('onboard.contactPersonPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.plantAddress')}
              </label>
              <input
                required
                value={plantLocation}
                onChange={(e) => setPlantLocation(e.target.value)}
                placeholder={t('onboard.plantAddressPlaceholder')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.quickZones')}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {HUB_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setBuyerCity(p.city);
                      setBuyerLat(String(p.lat));
                      setBuyerLng(String(p.lng));
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.city')}
                </label>
                <input
                  required
                  value={buyerCity}
                  onChange={(e) => setBuyerCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.latitude')}
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={buyerLat}
                  onChange={(e) => setBuyerLat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.longitude')}
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={buyerLng}
                  onChange={(e) => setBuyerLng(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.defaultDowntimeLoss')}
              </label>
              <input
                type="number"
                value={hourlyDowntimeCost}
                onChange={(e) => setHourlyDowntimeCost(e.target.value)}
                className="mt-1 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              {saving ? t('onboard.savingProfile') : t('onboard.completeBuyer')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSupplierSubmit} className="mt-6 space-y-4">
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
              {t('onboard.supplierPrivacyNote')}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.businessName')}
                </label>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t('onboard.businessNamePlaceholder')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.businessType')}
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Dealer">{t('onboard.typeDealer')}</option>
                  <option value="Distributor">{t('onboard.typeDistributor')}</option>
                  <option value="Repair Shop">{t('onboard.typeRepairShop')}</option>
                  <option value="Factory Surplus">{t('onboard.typeSurplus')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.pickupAddress')}
              </label>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('onboard.pickupAddressPlaceholder')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.quickZones')}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {HUB_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setSupplierCity(p.city);
                      setSupplierLat(String(p.lat));
                      setSupplierLng(String(p.lng));
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.city')}
                </label>
                <input
                  required
                  value={supplierCity}
                  onChange={(e) => setSupplierCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.latitude')}
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={supplierLat}
                  onChange={(e) => setSupplierLat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.longitude')}
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={supplierLng}
                  onChange={(e) => setSupplierLng(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.categoriesSupplied')}
              </label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCatIds.includes(cat.id)}
                      onChange={() => toggleCategory(cat.id)}
                      className="h-4 w-4 accent-sky-700"
                    />
                    <span>{cat.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('onboard.generalParts')}
              </label>
              <textarea
                rows={2}
                value={generalPartsText}
                onChange={(e) => setGeneralPartsText(e.target.value)}
                placeholder={t('onboard.generalPartsPlaceholder')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.maxRadius')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxAlertRadiusKm}
                  onChange={(e) => setMaxAlertRadiusKm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="flex flex-col justify-end gap-2 text-xs text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifyInApp}
                    onChange={(e) => setNotifyInApp(e.target.checked)}
                    className="h-4 w-4 accent-sky-700"
                  />
                  {t('onboard.receiveAlerts')}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifyHighUrgencyOnly}
                    onChange={(e) => setNotifyHighUrgencyOnly(e.target.checked)}
                    className="h-4 w-4 accent-sky-700"
                  />
                  {t('onboard.highUrgencyOnly')}
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              {saving ? t('onboard.savingProfile') : t('onboard.completeSupplier')}
            </button>
          </form>
        )}

        {roleChoice === 'technician' && (
          <form onSubmit={handleTechnicianSubmit} className="mt-6 space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{t('onboard.techUnverifiedNote')}</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.techFullName')}
                </label>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={techFullName}
                  onChange={(e) => setTechFullName(e.target.value)}
                  placeholder={t('onboard.techFullNamePh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.techCity')}
                </label>
                <input
                  required
                  type="text"
                  maxLength={80}
                  value={techCity}
                  onChange={(e) => setTechCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.techSpecialty')}
                </label>
                <input
                  required
                  type="text"
                  maxLength={160}
                  value={techSpecialty}
                  onChange={(e) => setTechSpecialty(e.target.value)}
                  placeholder={t('onboard.techSpecialtyPh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t('onboard.techPhone')}
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={techPhone}
                  onChange={(e) => setTechPhone(e.target.value)}
                  placeholder={t('onboard.techPhonePh')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={techAvailable}
                onChange={(e) => setTechAvailable(e.target.checked)}
                className="h-4 w-4 accent-sky-700"
              />
              {t('onboard.techAvailable')}
            </label>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              {saving ? t('onboard.savingProfile') : t('onboard.techSubmit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
