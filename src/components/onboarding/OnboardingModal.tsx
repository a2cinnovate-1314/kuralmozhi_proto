import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Volume2, CheckCircle2, Mic, Sparkles } from 'lucide-react';
import {
  ALL_MODULE_KEYS,
  BUSINESS_TYPE_LABELS,
  getDefaultModulesForBusinessType,
  MODULE_METADATA,
} from '../../data/businessPresets';
import { useAppStore } from '../../store/useAppStore';
import type { BusinessType, LanguageCode, ModuleKey } from '../../types/business';
import { speechSynthesisService } from '../../voice/speechSynthesisService';
import { Modal, PrimaryButton } from '../ui/Primitives';

const onboardingSchema = z.object({
  name: z.string().min(2, 'Business name is required'),
  ownerName: z.string().min(2, 'Owner name is required'),
  honorific: z.string().min(1),
  businessType: z.enum([
    'retail',
    'wholesale',
    'manufacturing',
    'trading',
    'service',
    'freelancer',
    'other',
  ]),
  address: z.string().optional(),
  state: z.string().min(2, 'State is required'),
  phone: z.string().optional(),
  preferredLanguage: z.enum(['ta', 'tanglish', 'en']),
  gstRegistered: z.boolean(),
  gstin: z.string().optional(),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

export function OnboardingModal() {
  const { onboardingOpen, setOnboardingOpen, createNewBusiness } = useAppStore();
  const [enabledModules, setEnabledModules] = useState<Record<ModuleKey, boolean>>(
    getDefaultModulesForBusinessType('retail'),
  );
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [micStatus, setMicStatus] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: '',
      ownerName: '',
      honorific: 'anna',
      businessType: 'retail',
      address: '',
      state: 'Tamil Nadu',
      phone: '',
      preferredLanguage: 'tanglish',
      gstRegistered: true,
      gstin: '',
    },
  });

  const businessType = useWatch({ control, name: 'businessType' });
  const preferredLanguage = useWatch({ control, name: 'preferredLanguage' });
  const ownerName = useWatch({ control, name: 'ownerName' });
  const honorific = useWatch({ control, name: 'honorific' });
  const gstRegistered = useWatch({ control, name: 'gstRegistered' });

  const handleTypeChange = (nextType: BusinessType) => {
    setValue('businessType', nextType);
    setEnabledModules(getDefaultModulesForBusinessType(nextType));
  };

  const handleRequestMic = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('Browser microphone API unavailable. Manual text input is always ready.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('Microphone permission granted! Ready for voice commands.');
    } catch {
      setMicStatus('Microphone permission denied. Allow mic access in browser settings.');
    }
  };

  const handleTestVoice = () => {
    const sample =
      preferredLanguage === 'ta'
        ? 'வணக்கம்! நான் உங்கள் குரல்மொழி. இன்னைக்கு உங்க பிசினஸுக்கு என்ன உதவி வேணும்?'
        : preferredLanguage === 'en'
          ? `Hello ${ownerName || 'there'}! I am KuralMozhi, your smart business partner.`
          : `Vanakkam ${honorific}! Naan KuralMozhi. Unga business-ku help panna ready-ah irukken.`;
    const res = speechSynthesisService.speak({
      text: sample,
      language: preferredLanguage as LanguageCode,
      femaleVoiceId: preferredLanguage === 'en' ? 'en-IN-NeerjaNeural' : 'ta-IN-PallaviNeural',
      onStart: () => setTestNotice(`Playing female neural voice (${res.activeVoiceName})...`),
      onError: (err) => setTestNotice(err),
    });
    setTestNotice(`Synthesizing female voice preview (${res.activeVoiceName})...`);
  };

  const onSubmit = async (values: OnboardingFormValues) => {
    await createNewBusiness({
      name: values.name.trim(),
      ownerName: values.ownerName.trim(),
      honorific: values.honorific,
      businessType: values.businessType,
      address: values.address?.trim() || 'Tamil Nadu, India',
      state: values.state,
      phone: values.phone?.trim() || '98400 00000',
      preferredLanguage: values.preferredLanguage,
      gstRegistered: values.gstRegistered,
      gstin: values.gstRegistered ? values.gstin?.trim() : undefined,
      enabledModules,
    });
    reset();
  };

  return (
    <Modal
      open={onboardingOpen}
      onClose={() => setOnboardingOpen(false)}
      title="Universal Business Onboarding"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Business Name *</span>
            <input
              {...register('name')}
              placeholder="e.g. Kovai Engineering Services"
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
            {errors.name && <p className="text-[11px] text-[#9E1D2F]">{errors.name.message}</p>}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Owner Name *</span>
            <input
              {...register('ownerName')}
              placeholder="e.g. Arun Kumar"
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
            {errors.ownerName && (
              <p className="text-[11px] text-[#9E1D2F]">{errors.ownerName.message}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Business Type</span>
            <select
              value={businessType}
              onChange={(e) => handleTypeChange(e.target.value as BusinessType)}
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            >
              {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((bt) => (
                <option key={bt} value={bt}>
                  {BUSINESS_TYPE_LABELS[bt].title}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Preferred Voice Language</span>
            <select
              {...register('preferredLanguage')}
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            >
              <option value="tanglish">Tanglish (Tamil + English)</option>
              <option value="ta">Tamil (தமிழ்)</option>
              <option value="en">Indian English</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Phone Number</span>
            <input
              {...register('phone')}
              placeholder="98400 12345"
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Form of Address</span>
            <select
              {...register('honorific')}
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            >
              <option value="anna">Anna</option>
              <option value="sir">Sir</option>
              <option value="madam">Madam</option>
              <option value="boss">Boss</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">Business Address</span>
            <input
              {...register('address')}
              placeholder="Street, City"
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#6F554E]">State (Place of Supply)</span>
            <input
              {...register('state')}
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
          </label>
        </div>

        {/* GST + Voice Preview + Mic Setup */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15">
          <label className="flex items-center gap-2 text-sm font-semibold text-[#2C1814] cursor-pointer">
            <input
              type="checkbox"
              {...register('gstRegistered')}
              className="accent-[#961F35] w-4 h-4"
            />
            GST Registered
          </label>
          {gstRegistered && (
            <input
              type="text"
              {...register('gstin')}
              placeholder="GSTIN (e.g. 33AAACK1234F1Z5)"
              className="rounded-xl border border-[#B74732]/20 bg-white px-3 py-1.5 text-sm uppercase outline-none focus:border-[#961F35]"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="button" size="sm" variant="outline" onClick={() => void handleRequestMic()}>
              <Mic className="w-4 h-4" /> Enable Mic
            </PrimaryButton>
            <PrimaryButton type="button" size="sm" variant="soft" onClick={handleTestVoice}>
              <Volume2 className="w-4 h-4" /> Female Voice Preview
            </PrimaryButton>
          </div>
        </div>

        {(testNotice || micStatus) && (
          <div className="text-xs text-[#6F554E] space-y-0.5">
            {micStatus && <p>{micStatus}</p>}
            {testNotice && <p>{testNotice}</p>}
          </div>
        )}

        {/* Voice Command Tutorial */}
        <div className="p-3.5 rounded-2xl bg-[#E5DDFB]/45 border border-[#4F359B]/15 text-xs space-y-1">
          <p className="font-bold text-[#4F359B] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Quick Voice Command Tutorial
          </p>
          <p className="text-[#2C1814]">
            Speak → Understand → Clarify → Confirm → Execute. Try: <em>"Inniku sales evlo?"</em>,{' '}
            <em>"2 kilo rice add pannu"</em>, or <em>"Transport expense 300 rupees add pannu"</em>.
          </p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#6F554E] mb-2">
            Configure Modules ({BUSINESS_TYPE_LABELS[businessType].subtitle})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto km-scrollbar p-1">
            {ALL_MODULE_KEYS.map((mk) => {
              const meta = MODULE_METADATA[mk];
              const checked = enabledModules[mk];
              return (
                <label
                  key={mk}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#E4F5E9]/70 border-[#1D6B42]/25 text-[#2C1814]'
                      : 'bg-white/60 border-[#B74732]/10 text-[#9A7E77]'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={meta.alwaysOn}
                    checked={checked}
                    onChange={(e) =>
                      setEnabledModules((prev) => ({ ...prev, [mk]: e.target.checked }))
                    }
                    className="accent-[#961F35]"
                  />
                  <span className="font-medium truncate">{meta.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <PrimaryButton type="button" variant="outline" onClick={() => setOnboardingOpen(false)}>
            Cancel
          </PrimaryButton>
          <PrimaryButton type="submit" variant="burgundy" disabled={isSubmitting}>
            <CheckCircle2 className="w-4 h-4" /> Complete Setup
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
