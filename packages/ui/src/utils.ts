import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatImageUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (url.startsWith('http')) return url
  
  const apiHost = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
  const cleanUrl = url.startsWith('/') ? url : `/${url}`
  
  if (cleanUrl.startsWith('/uploads')) {
    return `${apiHost}${cleanUrl}`
  }
  
  return url
}


/** Same-origin paths only; anything else falls back (blocks open redirects and javascript: URLs). */
export function safeRedirect(url: string | null | undefined, fallback = "/") {
  return url && /^\/(?![\/\\])[^\\\x00-\x1f]*$/.test(url) ? url : fallback
}
