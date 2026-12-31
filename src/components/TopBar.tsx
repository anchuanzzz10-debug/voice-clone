import { Loader2 } from 'lucide-react';
import { AppSection } from '../types';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  canGenerate: boolean;
  takesCount: number;
}

export function TopBar({
  activeSection,
  onNavigate,
  onGenerate,
  isGenerating,
  canGenerate,
  takesCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0E14]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className="text-lg font-bold tracking-tight text-[#F2F4F8] whitespace-nowrap shrink-0 cursor-pointer hover:text-white transition-colors"
        >
          Swara Studio
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav className="flex items-center gap-4 sm:gap-7 text-sm font-medium" aria-label="Primary">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeSection === 'studio'
                ? 'text-[#F2F4F8]'
                : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
            }`}
          >
            Studio
            {activeSection === 'studio' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#A3F026]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeSection === 'profile'
                ? 'text-[#F2F4F8]'
                : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
            }`}
          >
            Voice Profile
            {activeSection === 'profile' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#A3F026]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('takes')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeSection === 'takes'
                ? 'text-[#F2F4F8]'
                : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
            }`}
          >
            {takesCount > 0 ? `Takes (${takesCount})` : 'Takes'}
            {activeSection === 'takes' && (
              <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#A3F026]" />
            )}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden shrink-0 md:block">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !canGenerate}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#A3F026] px-4 text-xs sm:text-sm font-semibold text-[#0B0E14] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#B2F542] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Converting...</span>
              </>
            ) : (
              <span>Convert to Voice</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
