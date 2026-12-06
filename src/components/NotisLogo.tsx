import React from 'react';

interface NotisLogoProps {
  className?: string;
}

export const NotisLogo: React.FC<NotisLogoProps> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="notis-bg-grad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1A2F7A" />
        <stop offset="50%" stopColor="#1D4ED8" />
        <stop offset="100%" stopColor="#3B82F6" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#notis-bg-grad)" />
    <path
      d="M15 15.5C15 13.567 16.567 12 18.5 12H40L49 21V48.5C49 50.433 47.433 52 45.5 52H18.5C16.567 52 15 50.433 15 48.5V15.5Z"
      fill="#FAF9F6"
    />
    <path d="M40 12V19.5C40 20.328 40.672 21 41.5 21H49L40 12Z" fill="#DBE7FD" />
    <path
      d="M22.5 41.5V22.5H27.2L36.8 35.1V22.5H41.5V41.5H36.8L27.2 28.9V41.5H22.5Z"
      fill="#1D4ED8"
    />
    <rect x="22.5" y="45" width="11" height="2.4" rx="1.2" fill="#D97706" />
    <rect x="35.2" y="45" width="6.3" height="2.4" rx="1.2" fill="#CBD5E1" />
  </svg>
);
