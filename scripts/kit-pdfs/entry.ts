// scripts/kit-pdfs/entry.ts
//
// The page scripts/kit-pdfs.ts opens on the development server: the site's
// styles and one print page of the notation kit, src/pages/ScannerKitPrintPage.tsx,
// at /scanner/kit/<sheet>, with <sheet> taken from ?sheet=. It draws the very
// page /scanner/kit/:sheet draws, without the site's header and footer
// (which a printed page leaves off anyway) and without needing the scanner2
// switch, which routes that page on the site.
import '@/index.css'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ScannerKitPrintPage } from '@/pages/ScannerKitPrintPage'

const sheet = new URLSearchParams(window.location.search).get('sheet') ?? ''

createRoot(document.getElementById('root')!).render(
  createElement(
    MemoryRouter,
    { initialEntries: [`/scanner/kit/${sheet}`] },
    createElement(Routes, null, createElement(Route, { path: '/scanner/kit/:sheet', element: createElement(ScannerKitPrintPage) })),
  ),
)
