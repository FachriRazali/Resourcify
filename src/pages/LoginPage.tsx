import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useResourcify } from '../context/ResourcifyContext';

export function LoginPage() {
  const { signInWithGoogle, navigate } = useResourcify();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-[#F8F9FA] flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full max-w-[460px] bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-8 sm:p-10">
        <div className="mb-8">
          <p className="text-[13px] font-medium text-[#2E7D32] mb-2">
            Resourcify Account Access
          </p>
          <h1 className="font-editorial text-[30px] leading-[1.2] font-semibold text-[#212121] tracking-tight">
            Sign in to your account
          </h1>
          <p className="text-[15px] text-[#616161] mt-2 leading-relaxed">
            Access your household EcoCoin wallet, schedule sorted waste pickups, or manage operations as an administrator.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 px-4 py-3 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-[13px] font-medium"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-[15px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-60 rounded-lg transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2E7D32]"
        >
          <svg
            className="w-4 h-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          {isSubmitting ? 'Signing in...' : 'Continue with Google'}
          {!isSubmitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
        </button>

        <p className="text-[12px] text-[#616161] mt-4 leading-relaxed">
          Authenticated securely via Firebase Authentication. New households receive a 50 EcoCoin welcome credit.
        </p>

        <div className="mt-7 pt-6 border-t border-[#E5E7EB] flex items-center justify-between gap-4">
          <span className="text-[14px] text-[#616161]">
            Setting up a new household?
          </span>
          <button
            type="button"
            onClick={() => navigate('auth')}
            className="text-[14px] font-semibold text-[#2E7D32] hover:text-[#256628] hover:underline underline-offset-4 transition-colors whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D32] rounded px-1"
          >
            Register address
          </button>
        </div>
      </div>
    </main>
  );
}
