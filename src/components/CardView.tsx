import React from 'react';
import { Card, CardColor, CardValue } from '../types/uno.ts';

interface CardViewProps {
  card?: Card;
  isFaceDown?: boolean;
  isPlayable?: boolean;
  dimUnplayable?: boolean;
  onClick?: () => void;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  disabled?: boolean;
}

const COLOR_CLASSES: Record<
  CardColor,
  { bg: string; text: string; border: string; inner: string; cornerText: string }
> = {
  red: {
    bg: 'bg-red-600',
    text: 'text-red-600',
    border: 'border-white',
    inner: 'border-red-300/35',
    cornerText: 'text-white',
  },
  blue: {
    bg: 'bg-blue-600',
    text: 'text-blue-600',
    border: 'border-white',
    inner: 'border-blue-300/35',
    cornerText: 'text-white',
  },
  green: {
    bg: 'bg-emerald-600',
    text: 'text-emerald-600',
    border: 'border-white',
    inner: 'border-emerald-300/35',
    cornerText: 'text-white',
  },
  yellow: {
    bg: 'bg-amber-400',
    text: 'text-amber-600',
    border: 'border-neutral-950',
    inner: 'border-black/20',
    cornerText: 'text-neutral-950',
  },
  wild: {
    bg: 'bg-neutral-950',
    text: 'text-neutral-950',
    border: 'border-amber-400',
    inner: 'border-white/20',
    cornerText: 'text-white',
  },
};

const SIZE_CLASSES = {
  xs: {
    card: 'w-10 h-14 text-xs',
    oval: 'w-7 h-10',
    center: 'text-base',
    corner: 'text-[9px] px-1 py-0.5',
    iconSize: 'w-4 h-4',
    cornerIcon: 'w-2.5 h-2.5',
    wildBox: 'w-4 h-4',
  },
  sm: {
    card: 'w-14 h-20 text-sm',
    oval: 'w-11 h-15',
    center: 'text-2xl',
    corner: 'text-[11px] px-1 py-0.5',
    iconSize: 'w-5 h-5',
    cornerIcon: 'w-3 h-3',
    wildBox: 'w-6 h-6',
  },
  md: {
    card: 'w-20 h-28 text-base',
    oval: 'w-15 h-22',
    center: 'text-4xl',
    corner: 'text-sm px-1.5 py-1',
    iconSize: 'w-8 h-8',
    cornerIcon: 'w-3.5 h-3.5',
    wildBox: 'w-8 h-8',
  },
  lg: {
    card: 'w-24 h-36 text-lg',
    oval: 'w-19 h-28',
    center: 'text-5xl',
    corner: 'text-base px-2 py-1',
    iconSize: 'w-10 h-10',
    cornerIcon: 'w-4 h-4',
    wildBox: 'w-10 h-10',
  },
  xl: {
    card: 'w-32 h-48 text-xl',
    oval: 'w-25 h-38',
    center: 'text-6xl',
    corner: 'text-lg px-2.5 py-1.5',
    iconSize: 'w-12 h-12',
    cornerIcon: 'w-5 h-5',
    wildBox: 'w-12 h-12',
  },
};

const SkipSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <line x1="6.2" y1="6.2" x2="17.8" y2="17.8" />
  </svg>
);

const ReverseSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="square" strokeLinejoin="miter" className={className} aria-hidden="true">
    <path d="M4 9h14l-3.5-3.5" />
    <path d="M20 15H6l3.5 3.5" />
  </svg>
);

export const CardView: React.FC<CardViewProps> = ({
  card,
  isFaceDown = false,
  isPlayable = false,
  dimUnplayable = false,
  onClick,
  size = 'md',
  className = '',
  disabled = false,
}) => {
  const sizeConfig = SIZE_CLASSES[size];

  // Crisp sharp-edged card back
  if (isFaceDown || !card) {
    return (
      <div
        className={`relative ${sizeConfig.card} rounded-[2px] bg-neutral-950 border-2 border-neutral-200 shadow-[3px_3px_0px_#000] flex items-center justify-center select-none overflow-hidden transition-transform duration-150 ${className}`}
      >
        <div className="absolute inset-1 rounded-[1px] border border-neutral-700 bg-neutral-900 flex items-center justify-center overflow-hidden">
          <div className="w-[86%] h-[68%] -rotate-25 rounded-[45%] bg-red-600 flex items-center justify-center border-2 border-amber-300 shadow-[2px_2px_0px_#000]">
            <span className="font-display font-black italic text-amber-300 tracking-wider text-xs md:text-base select-none drop-shadow-[1px_1px_0px_#000]">
              UNO
            </span>
          </div>
        </div>
      </div>
    );
  }

  const colorConfig = COLOR_CLASSES[card.color] || COLOR_CLASSES.wild;

  const renderCardContent = (val: CardValue, isCorner = false) => {
    switch (val) {
      case 'skip':
        return <SkipSvg className={isCorner ? sizeConfig.cornerIcon : sizeConfig.iconSize} />;
      case 'reverse':
        return <ReverseSvg className={isCorner ? sizeConfig.cornerIcon : sizeConfig.iconSize} />;
      case 'draw2':
        return <span className="font-display font-black tracking-tight leading-none">+2</span>;
      case 'wild4':
        return isCorner ? (
          <span className="font-display font-black text-amber-300 leading-none">+4</span>
        ) : (
          <div className="flex flex-col items-center justify-center">
            <div className="grid grid-cols-2 w-7 h-7 md:w-8 md:h-8 border-2 border-black mb-0.5 shadow-[1px_1px_0px_#000]">
              <div className="bg-red-500" />
              <div className="bg-blue-500" />
              <div className="bg-amber-400" />
              <div className="bg-emerald-500" />
            </div>
            <span className="font-display text-sm md:text-base font-black text-neutral-950 leading-none">
              +4
            </span>
          </div>
        );
      case 'wild':
        return isCorner ? (
          <span className="font-display font-black text-amber-300 leading-none">W</span>
        ) : (
          <div className={`${sizeConfig.wildBox} rounded-[2px] overflow-hidden grid grid-cols-2 border-2 border-neutral-950 shadow-[2px_2px_0px_#000]`}>
            <div className="bg-red-500" />
            <div className="bg-blue-500" />
            <div className="bg-amber-400" />
            <div className="bg-emerald-500" />
          </div>
        );
      case '6':
      case '9':
        return (
          <span className="font-display font-black underline decoration-2 underline-offset-2 leading-none">
            {val}
          </span>
        );
      default:
        return <span className="font-display font-black leading-none">{val}</span>;
    }
  };

  const canInteract = !disabled && isPlayable && Boolean(onClick);

  return (
    <button
      type="button"
      onClick={canInteract ? onClick : undefined}
      disabled={!canInteract && Boolean(onClick)}
      aria-label={
        card.color === 'wild'
          ? card.value === 'wild4'
            ? 'Wild Draw 4'
            : 'Wild'
          : `${card.color} ${card.value}`
      }
      className={`relative ${sizeConfig.card} ${colorConfig.bg} rounded-[2px] border-2 ${colorConfig.border} select-none text-left transition-transform duration-150 transform-gpu ${
        canInteract
          ? 'cursor-pointer -translate-y-2.5 shadow-[4px_6px_0px_#000] ring-2 ring-amber-400 ring-offset-2 ring-offset-neutral-950 hover:-translate-y-5 hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-white'
          : dimUnplayable
          ? 'cursor-not-allowed opacity-55 saturate-75 translate-y-1 shadow-[2px_2px_0px_#000]'
          : disabled
          ? 'cursor-default opacity-85 shadow-[2px_2px_0px_#000]'
          : 'cursor-default shadow-[3px_3px_0px_#000]'
      } ${className}`}
      title={
        card.color === 'wild'
          ? card.value === 'wild4'
            ? 'Wild Draw 4 (+50 pts)'
            : 'Wild (+50 pts)'
          : `${card.color.toUpperCase()} ${card.value.toUpperCase()}`
      }
    >
      {/* Crisp inner bezel frame */}
      <div className={`absolute inset-[3px] border ${colorConfig.inner} pointer-events-none`} />

      {/* Top-left corner index */}
      <div
        className={`absolute top-0 left-0 ${sizeConfig.corner} font-black ${colorConfig.cornerText} leading-none select-none flex items-center justify-center`}
      >
        {renderCardContent(card.value, true)}
      </div>

      {/* Bottom-right corner index (rotated 180deg) */}
      <div
        className={`absolute bottom-0 right-0 ${sizeConfig.corner} font-black ${colorConfig.cornerText} leading-none rotate-180 select-none flex items-center justify-center`}
      >
        {renderCardContent(card.value, true)}
      </div>

      {/* Center White Oval Emblem */}
      <div className="absolute inset-0 flex items-center justify-center p-1.5 pointer-events-none">
        <div
          className={`${sizeConfig.oval} -rotate-25 rounded-[45%] bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.28)] flex items-center justify-center border border-black/25`}
        >
          <div
            className={`rotate-25 ${sizeConfig.center} ${colorConfig.text} leading-none select-none flex items-center justify-center`}
          >
            {renderCardContent(card.value, false)}
          </div>
        </div>
      </div>
    </button>
  );
};
