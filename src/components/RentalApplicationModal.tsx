import React, { useState } from 'react';
import { X, Send, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PropertyListing } from '../types/property';

import { AuthSession } from '../views/LoginView';

interface RentalApplicationModalProps {
  property: PropertyListing;
  session?: AuthSession;
  onClose: () => void;
  onSubmitApplication: (data: any) => Promise<void>;
}

export const RentalApplicationModal: React.FC<RentalApplicationModalProps> = ({
  property,
  session,
  onClose,
  onSubmitApplication
}) => {
  const [name, setName] = useState(session?.name || 'Ngonidzashe Carrel');
  const [email, setEmail] = useState(session?.email || 'tenant@smartrental.co.zw');
  const [phone, setPhone] = useState('+263 77 912 3456');
  const [moveInDate, setMoveInDate] = useState(() =>
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [occupants, setOccupants] = useState(2);
  const [employment, setEmployment] = useState('Senior Software Engineer');
  const [income, setIncome] = useState(5500);
  const [message, setMessage] = useState(
    'Interested in leasing this property. Verified Ethereum wallet ready for smart-contract deposit escrow.'
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmitApplication({
        listing_id: property.id,
        applicant_name: name,
        applicant_email: email,
        applicant_phone: phone,
        proposed_move_in: moveInDate,
        occupants,
        employment_status: employment,
        monthly_income_usd: income,
        message
      });
      setSubmitted(true);
    } catch (err: any) {
      console.error(err);
      setSubmitError(err?.message || 'Unable to submit rental application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-[#E4E9E4] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-[#E4E9E4] flex items-center justify-between bg-[#F8F7F2]/80">
          <div>
            <h3 className="font-bold text-[#123B32] text-sm">Submit Rental Application</h3>
            <p className="text-[11px] text-[#78817C] truncate max-w-sm mt-0.5">{property.title}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#78817C] hover:text-[#202824] rounded-xl hover:bg-[#E4E9E4]/60">
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#218C68] border border-[#218C68]/30 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-[#123B32]">Application Lodged Successfully</h4>
            <p className="text-xs text-[#78817C] max-w-xs mx-auto leading-relaxed">
              The landlord has received your application. Once approved, the rental deposit escrow can be funded directly on Sepolia testnet.
            </p>
            <button
              onClick={onClose}
              className="mt-4 px-6 py-2.5 bg-[#123B32] text-white text-xs font-bold rounded-xl hover:bg-[#0D2B24] transition-colors shadow-sm"
            >
              Close Window
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Phone Number</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Proposed Move-in</label>
                <input
                  type="date"
                  required
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Occupants Count</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={occupants}
                  onChange={(e) => setOccupants(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Monthly Income (USD)</label>
                <input
                  type="number"
                  value={income}
                  onChange={(e) => setIncome(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Message to Landlord</label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32] text-xs text-[#202824]"
              />
            </div>

            <div className="p-3 bg-emerald-50/70 border border-[#218C68]/30 rounded-xl flex items-center gap-2.5 text-[11px] text-[#123B32]">
              <ShieldCheck className="w-4 h-4 text-[#D9A441] shrink-0" />
              <span>Rental deposit of ${property.deposit_amount} will be held safely in smart-contract escrow.</span>
            </div>

            {submitError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 font-semibold">
                {submitError}
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] hover:bg-[#F8F7F2] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Send className="w-3.5 h-3.5 text-[#D9A441]" />
                <span>{submitting ? 'Submitting...' : 'Send Application'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
