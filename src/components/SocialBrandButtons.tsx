"use client";

import React from "react";
import { SUPPORT_CONTACTS } from "../modules/support/contacts";

export function BasalamLogoSvg({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="6" fill="#FF5C35" />
      <path
        d="M7.5 13.5C7.5 16.2614 9.73858 18.5 12.5 18.5C15.2614 18.5 17.5 16.2614 17.5 13.5V9.5C17.5 8.67157 16.8284 8 16 8H9C8.17157 8 7.5 8.67157 7.5 9.5V13.5Z"
        stroke="white"
        strokeWidth="2"
      />
      <path
        d="M10 8V6.5C10 5.39543 10.8954 4.5 12 4.5H13C14.1046 4.5 15 5.39543 15 6.5V8"
        stroke="white"
        strokeWidth="2"
      />
      <circle cx="12.5" cy="13.5" r="1.5" fill="white" />
    </svg>
  );
}

export function InstagramLogoSvg({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ig-grad" cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#ig-grad)" />
      <rect
        x="4.5"
        y="4.5"
        width="15"
        height="15"
        rx="4"
        stroke="white"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="3.6" stroke="white" strokeWidth="1.8" />
      <circle cx="16.5" cy="7.5" r="1.1" fill="white" />
    </svg>
  );
}

export function OfficialSocialLinks() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        href={SUPPORT_CONTACTS.social.basalamUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3.5 py-2 text-xs font-semibold text-orange-950 dark:text-orange-200 hover:bg-orange-500/20 transition"
      >
        <BasalamLogoSvg className="h-4 w-4 shrink-0" />
        <span>غرفه «از دست» در باسلام</span>
      </a>

      <a
        href={SUPPORT_CONTACTS.social.instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-xl border border-pink-500/30 bg-pink-500/10 px-3.5 py-2 text-xs font-semibold text-pink-950 dark:text-pink-200 hover:bg-pink-500/20 transition"
      >
        <InstagramLogoSvg className="h-4 w-4 shrink-0" />
        <span>صفحه اینستاگرام «از دست»</span>
      </a>
    </div>
  );
}
