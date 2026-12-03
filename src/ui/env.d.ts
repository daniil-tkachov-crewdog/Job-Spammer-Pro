// Type declarations for the UI: `window.api` (from preload) and the Electron <webview> JSX tag.
/// <reference types="vite/client" />
import type { Api } from '../shared/types'
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

declare global {
  interface Window {
    api: Api
  }
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string
        partition?: string
        allowpopups?: string
      }
    }
  }
}
